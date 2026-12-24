/* AgentX402 front end v1. Status, queue, explorer, market, motion. */
(function () {
  "use strict";
  var API = "https://agentx402-api.pages.dev";
  var BNB_CHAIN_ID = "0x38"; /* 56 */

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
    var items = ["LIVE NOW", "AGENT-402", "BNB CHAIN", "PREMINE 0", "21,000 PLATES", "7 EPOCHS", "250 FREE · MAX 1 PER WALLET", "0.0002 BNB PAID BAND", "MARKET FEE 2.5%", "WALLET OR AGENT SKILL", "PUBLIC EXPLORER"];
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
      '<span class="dim">mint LIVE NOW · free mint open · premine 0</span>',
      '<span class="p">$</span> agent mint free FCFS',
      '<span class="ok">pacing done · claim verified · plate sealed</span>',
      '<span class="p">$</span> agent claim plate',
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
      mintState: "LIVE NOW"
    };
    Object.keys(map).forEach(function (k) {
      $$('[data-status="' + k + '"]').forEach(function (el) { el.textContent = map[k]; });
    });
    if (open === true) {
      $$(".soon [data-soon-label]").forEach(function (el) { el.textContent = "LIVE NOW"; });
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
    if (connectBtn) connectBtn.textContent = account ? "Wallet connected" : "Connect wallet on BNB Chain";
    if (queueBtn) queueBtn.disabled = !account;
    if (walletLine) {
      walletLine.textContent = account
        ? "Connected: " + account + " · BNB Chain (chain 56)"
        : "No wallet connected yet. Queue join needs a BNB Chain wallet signature, zero gas, zero payment.";
    }
  }
  function ensureBnb() {
    return window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: BNB_CHAIN_ID }] })
      .catch(function (err) {
        if (err && err.code === 4902) {
          return window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{
              chainId: BNB_CHAIN_ID, chainName: "BNB Chain",
              nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
              rpcUrls: ["https://bsc-dataseed.binance.org"],
              blockExplorerUrls: ["https://bscscan.com"]
            }]
          });
        }
        throw err;
      });
  }
  if (connectBtn) {
    connectBtn.addEventListener("click", function () {
      if (!window.ethereum) {
        showResult("err", "<b>No wallet found in browser.</b> Install a BNB Chain-compatible wallet, or send an agent with skill.md. Queue join needs one signature from a wallet you control.");
        return;
      }
      connectBtn.disabled = true;
      connectBtn.textContent = "Connecting…";
      window.ethereum.request({ method: "eth_requestAccounts" })
        .then(function (accounts) {
          if (!accounts || !accounts[0]) throw new Error("No account returned.");
          account = accounts[0];
          return ensureBnb();
        })
        .then(function () {
          markStep("stepConnect", true);
          showResult("info", "<b>Wallet connected on BNB Chain.</b> Next: sign a free mint message. Signing costs zero gas and moves zero funds.");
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

  function apiPost(path, body) {
    return fetch(API + path, { method: "POST", headers: { "content-type": "application/json", "accept": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); });
  }
  function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
  if (queueBtn) {
    queueBtn.textContent = "Mint now";
    queueBtn.addEventListener("click", function () {
      if (!account || !window.ethereum) return;
      queueBtn.disabled = true;
      var session = null, kind = null;
      ensureBnb()
        .then(function () { queueBtn.textContent = "Starting mint…"; return apiPost("/api/mint/start", { wallet: account }); })
        .then(function (res) {
          if (!res.ok) throw new Error((res.body && (res.body.message || res.body.error)) || ("API " + res.status));
          session = res.body.session; kind = res.body.kind;
          showResult("info", "<b>" + (kind === "free" ? "Free plate pacing." : "Paid plate pacing.") + "</b> " + res.body.steps_total + " steps. Keep page open.");
          function poll() {
            return apiPost("/api/mint/step", { session: session }).then(function (r2) {
              if (!r2.ok) throw new Error((r2.body && r2.body.error) || "step failed");
              queueBtn.textContent = "Pacing " + r2.body.steps_done + "/" + r2.body.steps_total;
              markStep("stepSign", r2.body.steps_done > 0);
              if (r2.body.pacing_done) return r2.body;
              return sleep(1000).then(poll);
            });
          }
          return poll();
        })
        .then(function () {
          markStep("stepSign", true);
          if (kind === "free") {
            var message = "AgentX402 free mint claim\nWallet: " + account.toLowerCase() + "\nCollection: agentx402\nSession: " + session;
            queueBtn.textContent = "Waiting for signature…";
            return window.ethereum.request({ method: "personal_sign", params: [message, account] })
              .then(function (signature) { queueBtn.textContent = "Claiming plate…"; return apiPost("/api/mint/claim", { session: session, signature: signature }); });
          }
          queueBtn.textContent = "Confirm 0.0002 BNB in wallet…";
          return window.ethereum.request({ method: "eth_sendTransaction", params: [{ from: account, to: "0xBcD080905a051BcC33CbeDCa99FF1a5096e3450d", value: "0xb5e620f48000" }] })
            .then(function (txHash) {
              queueBtn.textContent = "Verifying payment…";
              function verify(tries) {
                return apiPost("/api/mint/verify", { wallet: account, tx_hash: txHash, session: session }).then(function (r3) {
                  if (r3.status === 202 && tries < 30) return sleep(3000).then(function () { return verify(tries + 1); });
                  return r3;
                });
              }
              return verify(0);
            });
        })
        .then(function (res) {
          var b = res.body || {};
          if (res.ok && (b.minted || b.duplicate)) {
            var plate = b.plate && b.plate.plate ? b.plate.plate : b.plate;
            markStep("stepQueue", true);
            showResult("ok", "<b>Plate #" + plate + " sealed.</b> Holder " + shortAddr(account) + ". Free left: " + (b.free_left !== undefined ? b.free_left : "—") + ". Record live in Explorer.");
            loadStatus();
          } else if (b.error === "free_sold_out") {
            showResult("info", "<b>Free 250 sold out.</b> Tap Mint now again for paid plate at 0.0002 BNB.");
          } else {
            showResult("err", "<b>Mint not sealed.</b> " + (b.message || b.error || ("API " + res.status)) + ". No plate issued. Paid tx stays verifiable, retry Mint now.");
          }
        })
        .catch(function (err) {
          showResult("err", "<b>Mint failed.</b> " + ((err && err.code === 4001) ? "Rejected in wallet. Nothing recorded." : ((err && err.message) || err)));
        })
        .then(function () { queueBtn.textContent = "Mint now"; refreshQueueButtons(); });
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
          explorerEmpty("No plates issued yet.", "Mint LIVE NOW. First sealed plate appears here with holder and epoch in public.");
          return;
        }
        plateRows.innerHTML = list.map(plateRow).join("");
      })
      .catch(function () {
        explorerEmpty("Explorer unreachable right now.", "Records cannot load at this moment. Retry shortly.");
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
            : '<div class="empty"><b>No record found.</b>Plate or wallet has no sealed record yet. Mint LIVE NOW.</div>';
        })
        .catch(function () {
          explorerEmpty("Explorer unreachable right now.", "Search cannot run at this moment. Retry shortly.");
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
          var price = pick(l, ["price_bnb", "price", "ask"]);
          var epoch = pick(l, ["epoch"]);
          return '<div class="row"><b>#' + String(id === null ? "?" : id).padStart(4, "0") +
            "</b><span>epoch " + (epoch === null ? "?" : epoch) + " · seller " + shortAddr(seller || "") +
            "</span><span>fee 2.5% shown before signing</span><em>" + (price === null ? "·" : price + " BNB") + "</em></div>";
        }).join("");
      })
      .catch(function () {
        listingRows.innerHTML = '<div class="empty"><b>No listings yet.</b>Market LIVE. List a sealed plate: wallet-to-wallet settlement, 2.5% platform fee shown before signing.</div>';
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

/* ===== v3: real 3D chip canvas, tilt, reveal, tabbar, progress ===== */
(function () {
  "use strict";
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* tabbar active */
  var path = location.pathname.replace(/\/$/, "").split("/").pop().replace(/\.html$/, "");
  document.querySelectorAll(".tabbar a").forEach(function (a) {
    if (a.getAttribute("data-tab") === path) a.classList.add("on");
  });

  /* scroll progress */
  var prog = document.getElementById("progress");
  if (prog) {
    var onScroll = function () {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      prog.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
    };
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
  }

  /* reveal on scroll */
  if (!reduced && "IntersectionObserver" in window) {
    var targets = document.querySelectorAll(
      "section.block, .dark, .manifesto, .card, .depth, .ledger, .phase, .faq details, .console, .term, .list div, .epoch, .stat");
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -4% 0px" });
    targets.forEach(function (el, i) {
      el.classList.add("rv");
      el.style.transitionDelay = (i % 3) * 70 + "ms";
      io.observe(el);
    });
  }

  /* ---------- 3D chip ---------- */
  var scene = document.getElementById("scene3d");
  var canvas = document.getElementById("chipCanvas");
  if (!scene || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  scene.classList.add("canvas-on");

  var W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);
  function resize() {
    var r = scene.getBoundingClientRect();
    W = r.width; H = r.height;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize(); addEventListener("resize", resize);

  var tiltX = 0, tiltY = 0, tTiltX = 0, tTiltY = 0, dragging = false, lastPX = 0, lastPY = 0;
  scene.addEventListener("pointermove", function (e) {
    var r = scene.getBoundingClientRect();
    var nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    var ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (dragging) {
      tTiltY = Math.max(-0.85, Math.min(0.85, tTiltY + (e.clientX - lastPX) * 0.008));
      tTiltX = Math.max(-0.55, Math.min(0.55, tTiltX + (e.clientY - lastPY) * 0.006));
    } else { tTiltY = nx * 0.55; tTiltX = ny * 0.35; }
    lastPX = e.clientX; lastPY = e.clientY;
    scene.style.setProperty("--px", nx.toFixed(3));
    scene.style.setProperty("--py", ny.toFixed(3));
  });
  scene.addEventListener("pointerdown", function (e) { dragging = true; lastPX = e.clientX; lastPY = e.clientY; });
  addEventListener("pointerup", function () { dragging = false; });
  scene.addEventListener("pointerleave", function () {
    if (!dragging) { tTiltX = 0; tTiltY = 0; scene.style.setProperty("--px", 0); scene.style.setProperty("--py", 0); }
  });

  function roundedSquare(half, rad, seg) {
    var pts = [], corners = [[half - rad, half - rad, 0], [-(half - rad), half - rad, Math.PI / 2],
      [-(half - rad), -(half - rad), Math.PI], [half - rad, -(half - rad), Math.PI * 1.5]];
    corners.forEach(function (c) {
      for (var i = 0; i <= seg; i++) {
        var a = c[2] + (i / seg) * Math.PI / 2;
        pts.push([c[0] + Math.cos(a) * rad, c[1] + Math.sin(a) * rad]);
      }
    });
    return pts;
  }
  var outline = roundedSquare(1, 0.30, 7);
  var traces = [
    [[-0.82, -0.62], [-0.30, -0.62], [-0.10, -0.42], [0.82, -0.42]],
    [[-0.82, 0.62], [-0.38, 0.62], [-0.16, 0.40], [0.82, 0.40]],
    [[-0.62, -0.82], [-0.62, -0.30], [-0.42, -0.10], [-0.42, 0.82]],
    [[0.62, -0.82], [0.62, -0.36], [0.42, -0.16], [0.42, 0.82]],
    [[-0.82, 0.02], [-0.34, 0.02], [-0.18, -0.14], [0.70, -0.14]],
    [[0.02, -0.82], [0.02, -0.34], [0.16, -0.20], [0.16, 0.70]]
  ];
  var nodes = [[-0.82, -0.62], [0.82, -0.42], [-0.82, 0.62], [0.82, 0.40], [-0.62, -0.82], [0.62, 0.82], [0.70, -0.14]];

  function frame(t) {
    var time = t * 0.001;
    tiltX += (tTiltX - tiltX) * 0.06;
    tiltY += (tTiltY - tiltY) * 0.06;
    var yaw = (reduced ? -0.35 : Math.sin(time * 0.55) * 0.66) + tiltY;
    var pitch = 0.86 + (reduced ? 0 : Math.sin(time * 0.42 + 1.2) * 0.13) + tiltX;
    var bob = reduced ? 0 : Math.sin(time * 1.15) * H * 0.018;
    var cx = W / 2, cy = H / 2 + bob;
    var S = Math.min(W * 0.335, H * 0.40);
    var cyaw = Math.cos(yaw), syaw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    function proj(x, y, z) {
      var x1 = x * cyaw - z * syaw, z1 = x * syaw + z * cyaw;
      var y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      var persp = 3.4 / (3.4 + z2 * 0.55);
      return [cx + x1 * S * persp, cy + y2 * S * persp, z2, persp];
    }
    ctx.clearRect(0, 0, W, H);

    /* glow + shadow */
    var glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, S * 2.1);
    glow.addColorStop(0, "rgba(245,197,66,0.55)"); glow.addColorStop(0.55, "rgba(240,185,11,0.20)"); glow.addColorStop(1, "rgba(240,185,11,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(cx, H * 0.90); ctx.scale(1, 0.16);
    var sh = ctx.createRadialGradient(0, 0, 4, 0, 0, S * 1.25);
    sh.addColorStop(0, "rgba(26,20,5,0.50)"); sh.addColorStop(1, "rgba(26,20,5,0)");
    ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(0, 0, S * 1.25, 0, 7); ctx.fill(); ctx.restore();

    /* drifting particles */
    for (var pi = 0; pi < 46; pi++) {
      var seed = pi * 137.5;
      var px2 = ((seed * 7.13) % W + W) % W + Math.sin(time * 0.35 + pi) * 14;
      var py2 = ((seed * 3.71 - time * (9 + (pi % 5) * 4)) % H + H) % H;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.4 + pi * 1.7));
      ctx.beginPath(); ctx.arc(px2, py2, pi % 7 === 0 ? 2.4 : 1.4, 0, 7);
      ctx.fillStyle = "rgba(216,204,255," + (0.55 * tw).toFixed(3) + ")"; ctx.fill();
    }

    /* orbit rings + satellites */
    for (var ring = 0; ring < 3; ring++) {
      var rr = 1.38 + ring * 0.24, tilt = 0.30 + ring * 0.10, rot = time * (0.22 + ring * 0.07) * (ring % 2 ? -1 : 1);
      ctx.beginPath();
      for (var i = 0; i <= 90; i++) {
        var a = (i / 90) * Math.PI * 2;
        var px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
        var p = proj(px, Math.sin(a) * tilt * 0.55, pz * 0.62);
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.strokeStyle = ring === 1 ? "rgba(240,185,11,0.55)" : "rgba(245,197,66,0.42)";
      ctx.setLineDash(ring === 1 ? [5, 7] : []); ctx.lineWidth = 1.4; ctx.stroke(); ctx.setLineDash([]);
      for (var sat = 0; sat < 2; sat++) {
        var sa = rot + sat * Math.PI * 1.13;
        var sp2 = proj(Math.cos(sa) * rr, Math.sin(sa) * tilt * 0.55, Math.sin(sa) * rr * 0.62);
        ctx.beginPath(); ctx.arc(sp2[0], sp2[1], ring === 0 ? 5 : 3.6, 0, 7);
        ctx.fillStyle = sat ? "#f0b90b" : "#f0b90b";
        ctx.shadowColor = sat ? "#f0b90b" : "#f0b90b"; ctx.shadowBlur = 16; ctx.fill(); ctx.shadowBlur = 0;
      }
    }

    /* stacked plates, back to front */
    var layers = [-0.34, -0.20, -0.07, 0.07];
    layers.forEach(function (z, li) {
      var top = li === layers.length - 1;
      var pts = outline.map(function (p) { return proj(p[0], p[1], z); });
      /* side extrusion */
      if (li > 0) {
        var below = outline.map(function (p) { return proj(p[0], p[1], layers[li - 1]); });
        for (var i = 0; i < pts.length; i++) {
          var j = (i + 1) % pts.length;
          if (pts[i][2] < -0.15 && pts[j][2] < -0.15) continue;
          ctx.beginPath();
          ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[j][0], pts[j][1]);
          ctx.lineTo(below[j][0], below[j][1]); ctx.lineTo(below[i][0], below[i][1]);
          ctx.closePath();
          ctx.fillStyle = "rgba(38,12,74," + (0.55 + li * 0.13) + ")"; ctx.fill();
        }
      }
      ctx.beginPath();
      pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
      ctx.closePath();
      var lightX = cx + Math.sin(time * 0.7) * S * 0.7;
      var g = ctx.createLinearGradient(cx - S, cy - S, lightX, cy + S);
      if (top) {
        g.addColorStop(0, "#8a6400"); g.addColorStop(0.45, "#0d0b06"); g.addColorStop(0.78, "#2a1e04"); g.addColorStop(1, "#c9930a");
      } else {
        g.addColorStop(0, "rgba(59,17,112," + (0.45 + li * 0.18) + ")");
        g.addColorStop(1, "rgba(13,4,28," + (0.55 + li * 0.15) + ")");
      }
      ctx.fillStyle = g;
      ctx.shadowColor = top ? "rgba(240,185,11,0.85)" : "transparent";
      ctx.shadowBlur = top ? 42 : 0;
      ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = top ? "#f5c542" : "rgba(240,185,11," + (0.35 + li * 0.18) + ")";
      ctx.lineWidth = top ? 2.6 : 1.6; ctx.stroke();

      if (!top) return;
      /* inner frame */
      var inner = roundedSquare(0.80, 0.24, 7).map(function (p) { return proj(p[0], p[1], z + 0.012); });
      ctx.beginPath();
      inner.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
      ctx.closePath(); ctx.strokeStyle = "rgba(255,224,138,0.45)"; ctx.lineWidth = 1.5; ctx.stroke();
      /* circuit traces with travelling pulse */
      traces.forEach(function (tr, ti) {
        ctx.beginPath();
        tr.forEach(function (p, i) {
          var q = proj(p[0], p[1], z + 0.02);
          if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
        });
        ctx.strokeStyle = ti % 2 ? "rgba(255,224,138,0.75)" : "rgba(245,197,66,0.85)";
        ctx.lineWidth = 2.1; ctx.stroke();
        var segLens = [], total = 0;
        for (var i = 1; i < tr.length; i++) {
          var d = Math.hypot(tr[i][0] - tr[i - 1][0], tr[i][1] - tr[i - 1][1]);
          segLens.push(d); total += d;
        }
        var dist = ((time * 0.55 + ti * 0.23) % 1) * total;
        for (var k = 0; k < segLens.length; k++) {
          if (dist <= segLens[k]) {
            var f = segLens[k] ? dist / segLens[k] : 0;
            var q2 = proj(tr[k][0] + (tr[k + 1][0] - tr[k][0]) * f,
                          tr[k][1] + (tr[k + 1][1] - tr[k][1]) * f, z + 0.03);
            ctx.beginPath(); ctx.arc(q2[0], q2[1], 3.4, 0, 7);
            ctx.fillStyle = "#ffe08a"; ctx.shadowColor = "#ffe08a"; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0;
            break;
          }
          dist -= segLens[k];
        }
      });
      nodes.forEach(function (n) {
        var q = proj(n[0], n[1], z + 0.02);
        ctx.beginPath(); ctx.arc(q[0], q[1], 4.6, 0, 7);
        ctx.fillStyle = "#ffe08a"; ctx.shadowColor = "#f5c542"; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
      });
      /* emblem sphere */
      var c = proj(0, 0, z + 0.10);
      var rad = S * 0.40 * c[3];
      var eg = ctx.createRadialGradient(c[0] - rad * 0.38, c[1] - rad * 0.42, rad * 0.08, c[0], c[1], rad);
      eg.addColorStop(0, "#ffffff"); eg.addColorStop(0.30, "#ffe08a"); eg.addColorStop(0.62, "#f0b90b"); eg.addColorStop(1, "#1a1405");
      ctx.beginPath();
      ctx.ellipse(c[0], c[1], rad, rad * (0.72 + Math.abs(Math.sin(yaw)) * 0.20), 0, 0, 7);
      ctx.fillStyle = eg; ctx.shadowColor = "rgba(245,197,66,0.95)"; ctx.shadowBlur = 46; ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,243,214,0.75)"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 " + Math.round(rad * 0.52) + "px Archivo, Arial, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(26,20,5,0.65)"; ctx.shadowBlur = 10;
      ctx.fillText("X402", c[0], c[1] + rad * 0.02);
      ctx.shadowBlur = 0;
      /* specular sweep */
      ctx.save(); ctx.clip();
      var sweep = ((time * 0.16) % 1.6) - 0.3;
      var sg = ctx.createLinearGradient(cx - S + sweep * S * 2.4, cy - S, cx - S + sweep * S * 2.4 + S * 0.55, cy + S);
      sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, "rgba(255,255,255,0.14)"); sg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sg; ctx.fillRect(cx - S * 1.4, cy - S * 1.4, S * 2.8, S * 2.8);
      ctx.restore();
    });

    if (!reduced) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
