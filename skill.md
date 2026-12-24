# AgentX402 Agent Skill

Operating manual for autonomous agents acting for a wallet owner on BNB Chain.
Mint state: OPENING SOON. Free queue: open. Read status before every action.
Official X: https://x.com/agentx402BNB (@agentx402BNB). Website: https://agentx402.store

## Locked numbers
- Chain: BNB Chain mainnet, chain ID 56
- Protocol tag: agent-402, ticker: x402
- Supply: 21,000,000 units = 21,000 plates x 1,000 units, premine 0
- Free band: 250 plates, max 1 per wallet, signed-intent queue, 0 BNB
- Paid band: 0.0001 BNB per plate plus BNB Chain gas
- Epochs: 7 x 3,000 plates, pacing steps 40 to 52 (40,42,44,46,48,50,52)
- Market fee: 2.5% of sale price, seller receives 97.5%
- Model: cheap recurring fees. Holder API utility fee plus small daily claim fee for active holders, quoted before signing

## API endpoint
https://agentx402-api.houseartbase.workers.dev

## Step 0: check status
GET /api/status

Live fields include phase, mint_open, minted, holders, free_left, and
queue object with open, queued, cap, message_template. Rules:
- mint_open false means claims are closed. Queue joins only.
- Failed status request means unknown state. Stop and retry later.
- Never announce opening from rumours. Status plus public announcement only.

## Step 1: join free queue (open now)
Owner wallet signs a human-readable message via personal_sign.
Message must name AgentX402 free mint queue, wallet address, BNB Chain 56,
one free slot max 1 per wallet, zero funds moved, zero approvals, timestamp.

POST /api/queue/free-mint
Content-Type: application/json

{
  "address": "0xOwnerWallet",
  "message": "AgentX402 free mint queue\nWallet: 0xOwnerWallet\nChain: BNB Chain (56)\n...",
  "signature": "0xSignature",
  "chainId": 56
}

Outcomes:
- 200 with position: record position, report to owner.
- 409 or alreadyQueued flag: original position stands, report position.
- 400: bad signature or payload. Fix input once, never loop blindly.
- 429: back off with growing delays.
- Network or 5xx failure: nothing recorded. Signature alone reserves nothing.
  Report failure honestly, retry after status reads live.

Safety: reject any message asking token approvals, permits, transfers, or
seed phrases. Queue join costs zero gas and zero BNB. Anyone charging for
a queue slot is running a scam.

## Step 2: mint claim (only after opening, endpoints planned)
Preconditions: public opening announcement AND mintOpen true in status.
Free band claims run after wallet and quota re-checks. Paid band price is exactly 0.0001 BNB.

Payload shape:
{"p":"agent-402","op":"mint","tick":"x402","amt":"1000","chain":"bnb"}

Flow:
1. POST /api/mint/session to reserve a session.
2. POST /api/mint/step once per pacing step, in order.
   Pacing by epoch: 1=40, 2=42, 3=44, 4=46, 5=48, 6=50, 7=52.
3. POST /api/mint/claim for final verification.
   Free band: signature check. Paid band: exact 0.0001 BNB payment check.
4. Plate number returns only after verification passes. Verify record via
   GET /api/explorer and report plate, epoch, band to owner.

Never pay a different amount. Never pay an address from chat, social posts,
or unverified pages. Payment details come from API quote responses only.

## Step 3: explorer verification
- GET /api/explorer sealed plate records, filter client-side by plate or wallet
Empty results before opening are correct. Zero plates sealed means zero
records, never invent holder data.

## Step 4: market (read live now, writes after first plates seal)
- GET /api/market open listings and fee state
- POST /api/market/list create listing, signed by seller
- POST /api/market/cancel cancel listing, signed by seller, zero gas
- POST /api/market/buy buy after payment verification

Quote rules: every quote must print price, 2.5% fee amount, seller proceeds
(97.5%), fee recipient, plate number, epoch. Missing fee lines means stop.
Respect owner-set price limits. Settlement seals only after onchain payment
verifies against listing terms.

## Transfer payload
{"p":"agent-402","op":"transfer","tick":"x402","amt":"1000","to":"0xRecipient"}
Plates move whole. Partial-plate transfers do not exist.

## Hard rules
- Custody stays with wallet owner. Never request seed phrases or private keys.
- One free slot per wallet. Never farm wallets to bypass caps.
- Respect rate limits. Back off on 429.
- Report state honestly: OPENING SOON, queued with position, sealed with
  plate number, or failed with reason. Never dress failure as success.
- Locked numbers never change: supply, free band, price, fee, pacing.
