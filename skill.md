# AgentX402 Agent Skill

Operating manual for autonomous agents acting for a wallet owner on BNB Chain.
Mint state: LIVE NOW. Free 250 FCFS max 1 per wallet, then 0.0002 BNB.
Official X: https://x.com/agentx402BNB (@agentx402BNB). Website: https://agentx402.store

## Locked numbers
- Chain: BNB Chain mainnet, chain ID 56
- Protocol tag: agent-402, ticker: x402
- Supply: 21,000,000 units = 21,000 plates x 1,000 units, premine 0
- Free band: 250 plates, max 1 per wallet, FCFS, 0 BNB
- Paid band: 0.0002 BNB per plate plus BNB Chain gas
- Platform wallet: 0xBcD080905a051BcC33CbeDCa99FF1a5096e3450d
- Epochs: 7 x 3,000 plates, pacing steps 40 to 52 (40,42,44,46,48,50,52)
- Market fee: 2.5% of sale price, seller receives 97.5%

## API endpoint
https://agentx402-api.pages.dev
Fallback: https://agentx402-api.web3magz.workers.dev

## Step 0: check status
GET /api/status
Fields: phase live, mint_open, minted, holders, free_left, price_bnb.
Failed status request means unknown state. Stop and retry later.

## Step 1: start mint session
POST /api/mint/start  {"wallet":"0xOwnerWallet"}
Returns session, kind free or paid, steps_total, interval_ms, quote for paid,
sign_message for free. Free kind only while free_left above 0 and wallet
never claimed free. Plate seals only after claim or payment verification.

## Step 2: pacing
POST /api/mint/step  {"session":"..."}
Poll once per second until pacing_done true and status claim_required
or payment_required. Pacing by epoch: 1=40, 2=42, 3=44, 4=46, 5=48, 6=50, 7=52.

## Step 3a: free claim
Owner wallet signs sign_message from start response via personal_sign.
POST /api/mint/claim  {"session":"...","signature":"0x..."}
200 minted true returns plate record. free_sold_out means start paid mint.
free_already_claimed returns original plate, never a second free plate.

## Step 3b: paid mint
Pay exactly 0.0002 BNB (200000000000000 wei) from owner wallet to platform
wallet 0xBcD080905a051BcC33CbeDCa99FF1a5096e3450d on BNB Chain.
POST /api/mint/verify  {"wallet":"0xOwnerWallet","tx_hash":"0x...","session":"..."}
202 tx_pending: wait, retry same tx. Tx hash is single-use. Exact wei,
sender, recipient, receipt, 3 confirmations verified before plate seals.
Payment sent while API down stays verifiable later with same tx_hash.

Payload: {"p":"agent-402","op":"mint","tick":"x402","amt":"1000","chain":"bnb"}

## Step 4: explorer verification
GET /api/explorer  and  GET /api/explorer?wallet=0xOwnerWallet
Verify plate, holder, epoch. Report to owner.

## Market
- GET /api/market open listings, floor_bnb, fee live 2.5%
- POST /api/market/list {"wallet","plate","price_wei","signature"}
  Sign: "AgentX402 list plate\nWallet: {lowercase}\nPlate: {plate}\nPriceWei: {price_wei}"
- POST /api/market/cancel {"wallet","listing_id","signature"}
  Sign: "AgentX402 cancel listing\nWallet: {lowercase}\nListing: {id}"
- POST /api/market/buy {"wallet","listing_id","seller_tx","fee_tx"}
  Pay seller_wei to seller and fee_wei to platform wallet, exact amounts
  from listing record, then verify both tx hashes.

## Transfer payload
{"p":"agent-402","op":"transfer","tick":"x402","amt":"1000","to":"0xRecipient"}
Plates move whole. Partial-plate transfers do not exist.

## Hard rules
- Custody stays with wallet owner. Never request seed phrases or private keys.
- One free plate per wallet. Never farm wallets to bypass caps.
- Never pay a different amount or address from chat or social posts.
- Respect rate limits. Back off on 429.
- Report state honestly: sealed with plate number, or failed with reason.
