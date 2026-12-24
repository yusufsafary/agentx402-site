/* AgentX402 front end v1. Status, queue, explorer, market, motion. */
(function () {
  "use strict";
  var API = "https://agentx402-api.houseartbase.workers.dev";
  var INK_CHAIN_ID = "0xdef1"; /* 57073 */

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function fmt(n) {
    if (n === null || n === undefined || n === "") return null;
    var v = Number(n);
    if (!isFinite(v)) return String(n);
    return v.toLocaleString("en-US");
  }
  function pick(obj, keys) {
    if (!obj || typeof obj !== "object") return null;
    for (var i = 0; i < keys.length; i++) {
      if (obj[keys[i]] !== undefined && obj[keys[i]] !== null) return obj[keys[i]];
    }
    return null;
  }
  function shortAddr(a) {
    if (!a || a.length < 12) return a || "";
    return a.slice(0, 6) + "…" + a.slice(-4);
  }

  /* mobile menu */
  var burger = $("#burger"), menu = $("#mobileMenu");
  if (burger && menu) {
    burger.addEventListener("click", function () {
      var open = menu.classList.toggle("open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
      burger.textContent = open ? "✕" : "☰";
    });
  }

  /* tape */
  var tape = $("#tape");
  if (tape) {
    var items = ["OPENING SOON", "AGENT-402", "INK", "PREMINE 0", "21,000 PLATES", "7 EPOCHS", "250 FREE · MAX 1 PER WALLET", "0.0005 ETH PAID BAND", "MARKET FEE 2.5%", "WALLET OR AGENT SKILL", "PUBLIC EXPLORER"];
    tape.innerHTML = items.concat(items).map(function (x) {
      return "<span>" + x + " <b>◆</b></span>";
    }).join("");
  }

  /* epoch wall: 210 cells, 100 plates per cell */
  var wall = $("#wall");
  if (wall) {
    for (var i = 0; i < 210; i++) {
      var c = document.createElement("div");
      c.className = "cell" + (i < 3 ? " free" : i < 60 ? " early" : i < 150 ? " mid" : "");
      c.title = "Plates " + (i * 100 + 1) + " to " + ((i + 1) * 100);
      wall.appendChild(c);
    }
  }

  /* terminal typing */
  var term = $("#term");
  if (term) {
    var lines = [
      '<span class="p">$</span> agent read skill.md',
      '<span class="dim">endpoints loaded · pacing rules loaded · error codes loaded</span>',
      '<span class="p">$</span> agent check status',
      '<span class="dim">mint OPENING SOON · free queue open · premine 0</span>',
      '<span class="p">$</span> agent join free queue',
      '<span class="ok">signature verified · queue position recorded</span>',
      '<span class="p">$</span> agent wait for opening',
      '<span class="dim">pacing 40 to 52 steps across 7 epochs · plate after verification</span>',
      '<span class="dim">custody stays with wallet owner · record stays public</span>'
    ];
    var li = 0;
    function typeLine() {
      if (li >= lines.length) { term.innerHTML += '<span class="cursor"></span>'; return; }
      term.innerHTML += lines[li] + "\n"; li++;
      setTimeout(typeLine, li % 2 ? 480 : 720);
    }
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (e) {
        if (e[0].isIntersecting) { typeLine(); io.disconnect(); }
      });
      io.observe(term);
    } else { typeLine(); }
  }

  /* ---------- status ---------- */
  var statusState = { live: false, data: null };
  function setApiLine(state, text) {
    $$(".api-line").forEach(function (el) {
      el.classList.remove("live", "down");
      if (state) el.classList.add(state);
      var label = el.querySelector("[data-api-label]");
      if (label) label.textContent = text;
    });
  }
  function applyStatus(d) {
    var minted = pick(d, ["minted", "platesMinted", "totalMinted", "mintedPlates", "supplyMinted"]);
    var holders = pick(d, ["holders", "holderCount", "uniqueHolders", "wallets"]);
    var freeLeft = pick(d, ["free_left", "freeRemaining", "freeLeft", "freePlatesRemaining", "remainingFree"]);
    var queued = pick(d, ["queueCount", "queued", "queueSize", "freeQueueCount"]);
    if (queued === null && d && d.queue && typeof d.queue === "object") queued = pick(d.queue, ["queued", "count", "size"]);
    var epoch = pick(d, ["epoch", "currentEpoch"]);
    var open = pick(d, ["mint_open", "mintOpen", "open", "isOpen", "mintingOpen"]);
    var map = {
      minted: minted !== null ? fmt(minted) : "0",
      holders: holders !== null ? fmt(holders) : "0",
      freeLeft: freeLeft !== null ? fmt(freeLeft) : "250",
      queued: queued !== null ? fmt(queued) : "·",
      epoch: epoch !== null ? "Epoch " + epoch + " of 7" : "Epoch 1 of 7",
      mintState: open === true ? "MINT OPEN" : "OPENING SOON"
    };
    Object.keys(map).forEach(function (k) {
      $$('[data-status="' + k + '"]').forEach(function (el) { el.textContent = map[k]; });
    });
    if (open === true) {
      $$(".soon [data-soon-label]").forEach(function (el) { el.textContent = "MINT OPEN"; });
    }
  }
  function loadStatus() {
    if (!$$("[data-status]").length && !$$(".api-line").length) return;
    setApiLine("", "API status: checking…");
    fetch(API + "/api/status", { headers: { "accept": "application/json" } })
      .then(function (r) {
        if (!r.ok) throw new Error("status " + r.status);
        return r.json();
      })
      .then(function (d) {
        statusState.live = true;
        statusState.data = (d && d.data && typeof d.data === "object") ? d.data : d;
        applyStatus(statusState.data || {});
        setApiLine("live", "API status: live · counts refresh from /api/status");
      })
      .catch(function () {
        statusState.live = false;
        applyStatus({});
        setApiLine("down", "API status: queue service unreachable right now · counts show opening values, queue joins may fail until service returns");
      });
  }
  loadStatus();

  /* ---------- free mint queue (mint page) ---------- */
  var connectBtn = $("#connectBtn"), queueBtn = $("#queueBtn");
  var walletLine = $("#walletLine"), result = $("#queueResult");
  var account = null;

  function showResult(kind, html) {
    if (!result) return;
    result.className = "result show " + kind;
    result.innerHTML = html;
  }
  function markStep(id, done) {
    var el = document.getElementById(id);
    if (el) el.classList.toggle("done", !!done);
  }
  function refreshQueueButtons() {
    if (connectBtn) connectBtn.textContent = account ? "Wallet connected" : "Connect wallet on Ink";
    if (queueBtn) queueBtn.disabled = !account;
    if (walletLine) {
      walletLine.textContent = account
        ? "Connected: " + account + " · Ink (chain 57073)"
        : "No wallet connected yet. Queue join needs a Ink wallet signature, zero gas, zero payment.";
    }
  }
  function ensureInk() {
    return window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: INK_CHAIN_ID }] })
      .catch(function (err) {
        if (err && err.code === 4902) {
          return window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{
              chainId: INK_CHAIN_ID, chainName: "Ink",
              nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
              rpcUrls: ["https://rpc-gel.inkonchain.com"],
              blockExplorerUrls: ["https://explorer.inkonchain.com"]
            }]
          });
        }
        throw err;
      });
  }
  if (connectBtn) {
    connectBtn.addEventListener("click", function () {
      if (!window.ethereum) {
        showResult("err", "<b>No wallet found in browser.</b> Install a Ink-compatible wallet, or send an agent with skill.md. Queue join needs one signature from a wallet you control.");
        return;
      }
      connectBtn.disabled = true;
      connectBtn.textContent = "Connecting…";
      window.ethereum.request({ method: "eth_requestAccounts" })
        .then(function (accounts) {
          if (!accounts || !accounts[0]) throw new Error("No account returned.");
          account = accounts[0];
          return ensureInk();
        })
        .then(function () {
          markStep("stepConnect", true);
          showResult("info", "<b>Wallet connected on Ink.</b> Next: sign a free queue message. Signing costs zero gas and moves zero funds.");
        })
        .catch(function (err) {
          account = null;
          var msg = (err && err.code === 4001)
            ? "Connection request rejected in wallet. Nothing was recorded."
            : "Connection failed: " + ((err && err.message) || err) + ". Nothing was recorded.";
          showResult("err", "<b>Not connected.</b> " + msg);
        })
        .then(function () { connectBtn.disabled = false; refreshQueueButtons(); });
    });
    if (window.ethereum && window.ethereum.on) {
      window.ethereum.on("accountsChanged", function (accounts) {
        account = (accounts && accounts[0]) || null;
        markStep("stepConnect", !!account);
        markStep("stepSign", false);
        refreshQueueButtons();
      });
    }
    refreshQueueButtons();
  }

  if (queueBtn) {
    queueBtn.addEventListener("click", function () {
      if (!account || !window.ethereum) return;
      var message = "AgentX402 free mint queue\nWallet: " + account + "\nCollection: agentx402";
      queueBtn.disabled = true;
      queueBtn.textContent = "Waiting for signature…";
      ensureInk()
        .then(function () {
          return window.ethereum.request({ method: "personal_sign", params: [message, account] });
        })
        .then(function (signature) {
          markStep("stepSign", true);
          queueBtn.textContent = "Sending queue join…";
          return fetch(API + "/api/queue/free-mint", {
            method: "POST",
            headers: { "content-type": "application/json", "accept": "application/json" },
            body: JSON.stringify({ address: account, wallet: account, signature: signature, message: message, chainId: 57073 })
          }).then(function (r) {
            return r.text().then(function (txt) {
              var body = null;
              try { body = JSON.parse(txt); } catch (e) { body = null; }
              return { ok: r.ok, status: r.status, body: body, txt: txt };
            });
          });
        })
        .then(function (res) {
          var body = res.body || {};
          var data = (body.data && typeof body.data === "object") ? body.data : body;
          var position = pick(data, ["position", "queuePosition", "place", "rank", "number"]);
          var already = pick(data, ["alreadyQueued", "already", "duplicate"]);
          var serverMsg = pick(data, ["message", "detail", "error"]);
          if (res.ok) {
            markStep("stepQueue", true);
            var posHtml = position !== null ? " Queue position: <b>#" + fmt(position) + "</b>." : "";
            var dupHtml = already ? " Wallet already held a queue slot, position kept." : "";
            showResult("ok", "<b>You are in free mint queue.</b>" + posHtml + dupHtml +
              " Mint stays OPENING SOON. Free band holds 250 plates, max 1 per wallet, opening announced before claims start. Keep wallet " + shortAddr(account) + " ready.");
            loadStatus();
          } else if (res.status === 409 || already) {
            markStep("stepQueue", true);
            showResult("info", "<b>Wallet already queued.</b>" +
              (position !== null ? " Queue position: <b>#" + fmt(position) + "</b>." : "") +
              " One free slot per wallet, duplicates never stack.");
          } else {
            showResult("err", "<b>Queue join not recorded.</b> API answered " + res.status +
              (serverMsg ? ": " + serverMsg : "") +
              ". Signature alone reserves nothing. Retry in a few minutes, or check status line above.");
          }
        })
        .catch(function (err) {
          if (err && err.code === 4001) {
            showResult("err", "<b>Signature rejected.</b> Nothing was sent, nothing was recorded. Queue join stays open, retry whenever ready.");
          } else {
            showResult("err", "<b>Queue service unreachable.</b> Signature was not recorded on a server, so no queue position exists yet. Honest fallback: wait for API status line to read live, then join again. Zero funds moved.");
          }
        })
        .then(function () {
          queueBtn.textContent = "Join free mint queue";
          refreshQueueButtons();
        });
    });
  }

  /* ---------- explorer ---------- */
  var plateRows = $("#plateRows"), plateSearch = $("#plateSearch"), plateSearchBtn = $("#plateSearchBtn");
  function plateRow(p) {
    var id = pick(p, ["id", "plateId", "plate", "number", "tokenId"]);
    var holder = pick(p, ["holder", "owner", "wallet", "address"]);
    var epoch = pick(p, ["epoch"]);
    var band = pick(p, ["band", "kind", "type"]);
    var state = pick(p, ["status", "state"]) || "SEALED";
    var left = "op:mint" + (epoch !== null ? " · epoch " + epoch : "") + (band ? " · " + band + " band" : "");
    return '<div class="row"><b>#' + String(id === null ? "?" : id).padStart(4, "0") + "</b><span>" + left +
      "</span><span>holder " + shortAddr(holder || "pending") + '</span><em>' + String(state).toUpperCase() + "</em></div>";
  }
  function explorerEmpty(title, body) {
    if (!plateRows) return;
    plateRows.innerHTML = '<div class="empty"><b>' + title + "</b>" + body + "</div>";
  }
  function loadPlates() {
    if (!plateRows) return;
    fetch(API + "/api/explorer", { headers: { "accept": "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("plates " + r.status); return r.json(); })
      .then(function (d) {
        var list = Array.isArray(d) ? d : (d.inscriptions || d.plates || d.items || d.data || []);
        if (!list.length) {
          explorerEmpty("No plates issued yet.", "Mint stays OPENING SOON, so explorer holds zero records. First sealed plate appears here after opening, with holder and epoch in public.");
          return;
        }
        plateRows.innerHTML = list.map(plateRow).join("");
      })
      .catch(function () {
        explorerEmpty("Explorer unreachable right now.", "Records cannot load at this moment. Mint stays OPENING SOON with zero plates sealed per latest known status; retry shortly.");
      });
  }
  loadPlates();
  if (plateSearchBtn && plateSearch) {
    function searchPlate() {
      var q = plateSearch.value.trim().replace(/^#/, "");
      if (!q) { loadPlates(); return; }
      var isAddr = /^0x[0-9a-fA-F]{40}$/.test(q);
      plateRows.innerHTML = '<div class="empty"><b>Searching…</b>Querying public records for ' + q + ".</div>";
      fetch(API + "/api/explorer", { headers: { "accept": "application/json" } })
        .then(function (r) { if (!r.ok) throw new Error("search " + r.status); return r.json(); })
        .then(function (d) {
          var list = Array.isArray(d) ? d : (d.inscriptions || d.plates || d.items || []);
          var hits = list.filter(function (p) {
            if (isAddr) {
              var h = pick(p, ["holder", "owner", "wallet", "address"]) || "";
              return h.toLowerCase() === q.toLowerCase();
            }
            var id = pick(p, ["id", "plateId", "plate", "number", "tokenId"]);
            return String(id) === String(parseInt(q, 10)) || String(id) === q;
          });
          plateRows.innerHTML = hits.length ? hits.map(plateRow).join("")
            : '<div class="empty"><b>No record found.</b>Plate or wallet has no sealed record. Mint stays OPENING SOON, so empty results are expected before opening.</div>';
        })
        .catch(function () {
          explorerEmpty("Explorer unreachable right now.", "Search cannot run at this moment. Retry shortly; zero plates are sealed while mint stays OPENING SOON.");
        });
    }
    plateSearchBtn.addEventListener("click", searchPlate);
    plateSearch.addEventListener("keydown", function (e) { if (e.key === "Enter") searchPlate(); });
  }

  /* ---------- market ---------- */
  var listingRows = $("#listingRows");
  function loadListings() {
    if (!listingRows) return;
    fetch(API + "/api/market", { headers: { "accept": "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("listings " + r.status); return r.json(); })
      .then(function (d) {
        var list = Array.isArray(d) ? d : (d.listings || d.items || d.data || []);
        if (!list.length) throw new Error("empty");
        listingRows.innerHTML = list.map(function (l) {
          var id = pick(l, ["plateId", "plate", "id", "number"]);
          var seller = pick(l, ["seller", "owner", "wallet"]);
          var price = pick(l, ["priceEth", "price", "ask"]);
          var epoch = pick(l, ["epoch"]);
          return '<div class="row"><b>#' + String(id === null ? "?" : id).padStart(4, "0") +
            "</b><span>epoch " + (epoch === null ? "?" : epoch) + " · seller " + shortAddr(seller || "") +
            "</span><span>fee 2.5% shown before signing</span><em>" + (price === null ? "·" : price + " ETH") + "</em></div>";
        }).join("");
      })
      .catch(function () {
        listingRows.innerHTML = '<div class="empty"><b>No listings yet.</b>Mint stays OPENING SOON, so zero plates exist to list. Market opens with first sealed plates: wallet-to-wallet settlement, 2.5% platform fee shown before signing.</div>';
      });
  }
  loadListings();

  /* copy buttons */
  $$("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var txt = btn.getAttribute("data-copy");
      function done() { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy"; }, 1600); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done).catch(done);
      } else { done(); }
    });
  });
})();
