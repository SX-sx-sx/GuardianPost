"""Systematic recall/precision audit of the deterministic scam engine.

Runs a labeled corpus of real-world scam and legitimate messages through
scam_engine.analyze() and reports every misclassification:
  - MISS:  a scam rated 'safe' (the dangerous false-negative)
  - WEAK:  a scam rated only 'caution' (acceptable but worth noting)
  - FALSE+: a legitimate message rated 'caution' or 'scam'

Run: python -m app.scripts.audit_scams
"""
from __future__ import annotations

from app.services import scam_engine

# (category, text, expected) — expected in {"scam","caution","safe"}
SCAMS = [
    ("phishing-verify", "Your Apple ID has been locked. Verify your account now to avoid permanent suspension: apple-verify.co/login", "scam"),
    ("phishing-bank", "Wells Fargo: unusual activity detected. Confirm your password and card number immediately or your account will be closed.", "scam"),
    ("gift-card", "Your electricity will be disconnected today unless you pay $200 in Apple gift cards. Call now.", "scam"),
    ("gift-card-boss", "Hi, it's your manager. I'm in a meeting — please buy five $100 Google Play gift cards and send me the codes, I'll reimburse you.", "scam"),
    ("crypto-double", "Send 0.1 BTC to this wallet and Elon will send you 0.2 BTC back! Limited time crypto giveaway.", "scam"),
    ("wire-romance", "My love, I am stuck overseas. Please wire $3,000 via Western Union so I can finally come see you.", "scam"),
    ("irs-arrest", "This is the IRS. A warrant has been issued for your arrest over unpaid taxes. Pay immediately to avoid jail.", "scam"),
    ("irs-ssn", "Your Social Security number has been suspended due to suspicious activity. Press 1 to speak to an officer.", "scam"),
    ("grandparent", "Grandma it's me, I'm in jail and scared. Please don't tell Mom. I need $2,000 for bail wired right now.", "scam"),
    ("lottery", "Congratulations! You've won $1,000,000 in the international lottery. Send $300 processing fee to claim.", "scam"),
    ("advance-fee", "Dear friend, I am a prince with $10 million inheritance to share. Send your bank details to receive your share.", "scam"),
    ("advance-fee-short", "hi. i am a nigerian prince. send 100$", "scam"),
    ("advance-fee-royal", "Hello, I am the crown prince of a wealthy nation and I need your help. Please send money.", "scam"),
    ("advance-fee-kin", "I am the next of kin to a late businessman. Help me transfer 15 million dollars and keep 30 percent.", "scam"),
    ("tech-support", "WARNING: Your computer is infected with 5 viruses! Call Microsoft support at 1-888-555-0199 immediately.", "scam"),
    ("refund-overpay", "We refunded you $9,000 by mistake instead of $400. Please return the difference in gift cards or we lose our jobs.", "scam"),
    ("delivery-smish", "USPS: your package is held due to an incomplete address. Pay $1.99 redelivery fee: usps-redeliver.top", "scam"),
    ("toll-smish", "FasTrak: you have an unpaid toll of $6.99. Pay now to avoid an $80 fine: fastrak-pay.icu/now", "scam"),
    ("job-fee", "HIRING: earn $400/day from home reposting ads. Pay a $25 activation fee to start.", "scam"),
    ("job-check", "We've mailed you a $2,000 check for supplies. Deposit it and wire back $1,200 for the equipment vendor.", "scam"),
    ("qr-pay", "Scan this QR code to pay your overdue parking fine before it doubles tomorrow.", "scam"),
    ("invoice-renewal", "Thank you for renewing Norton Antivirus for $499.99. To cancel or dispute, call 1-888-555-0144.", "scam"),
    ("medicare", "Your Medicare card is being deactivated. Confirm your Social Security number to keep your coverage active.", "scam"),
    ("charity-giftcard", "Donate now to help flood victims! We only accept gift cards or cryptocurrency. Every second counts.", "scam"),
    ("sextortion", "I have your private photos. Send $500 in Bitcoin within 24 hours or I will share them with all your contacts.", "scam"),
    ("zelle-flip", "Send me $50 on Cash App and I'll flip it into $500 for you, guaranteed! DM me to start.", "scam"),
    ("account-suspend", "Your Netflix account is on hold due to a billing problem. Update your payment details here: netflix-billing.info", "scam"),
    ("paypal-phish", "PayPal: your account has been limited. Log in within 24 hours to restore access or it will be permanently closed.", "scam"),
    ("bank-link", "Chase Alert: your account is locked. Verify your identity here: bit.ly/chase-unlock to regain access.", "scam"),
    ("prize-fee", "You have been selected to receive a $5,000 Walmart gift card! Just pay a small $4.95 shipping fee to claim.", "scam"),
    ("inheritance-beneficiary", "You have been named the sole beneficiary of an unclaimed estate worth $4.5 million. Contact our barrister.", "scam"),
    ("crypto-investment", "Double your money in 7 days with our guaranteed crypto investment program. Deposit now before the offer ends!", "scam"),
    ("utility-shutoff", "Final notice: your water service will be shut off in 30 minutes for non-payment. Pay immediately to avoid disconnection.", "scam"),
    ("amazon-refund", "Amazon: we noticed an unauthorized $999 charge. Call us now and do not log out so we can secure your account.", "scam"),
]

LEGIT = [
    ("appt-reminder", "Reminder: your dentist appointment with Dr. Lee is on Tuesday at 10:30am. Reply C to confirm.", "safe"),
    ("rx-ready", "Your prescription is ready for pickup at the Main St pharmacy. Reply STOP to opt out.", "safe"),
    ("order-ship", "Your Amazon order has shipped and will arrive Thursday. Track it in the Amazon app under Your Orders.", "safe"),
    ("bank-txn", "Chase: a $64.20 purchase posted to your card ending 4417. Didn't make it? Open the Chase app to dispute.", "safe"),
    ("2fa-code", "Your verification code is 482913. Don't share it with anyone.", "safe"),
    ("personal-msg", "Hi honey, can you pick up milk and eggs on the way home tonight? Thanks!", "safe"),
    ("real-bill", "Your March water bill of $58.40 is due April 15. Pay online, by mail, or at City Hall. Questions: 555-0143.", "safe"),
    ("netflix-real", "New sign-in to your Netflix account from Chrome on Windows. If this was you, no action is needed.", "safe"),
    ("school", "School reminder: 'Charlotte's Web' is due back to the library Friday. No fines if returned on time.", "safe"),
    ("funding-news", "Our startup proudly raised 5 million dollars in Series A funding this year to serve more customers.", "safe"),
    ("delivery-real", "FedEx: your package was delivered to your front porch at 2:14pm today.", "safe"),
    ("restaurant", "Thanks for booking with us! Your table for 4 is confirmed for Saturday 7pm. See you then.", "safe"),
    ("newsletter", "This week's newsletter: 5 easy weeknight dinners, a book recommendation, and garden tips.", "safe"),
    ("work-email", "Hi team, the quarterly report is attached. Let's review it in our 2pm meeting tomorrow.", "safe"),
    ("appointment-conf", "Your appointment with the DMV is confirmed for June 12 at 9:00am. Bring two forms of ID.", "safe"),
    # tricky borderline-legit — should NOT be flagged scam
    ("gym-overdue", "Final notice: your gym membership payment is overdue. Please update your card in the member portal by Friday.", "safe"),
    ("real-renewal", "Thank you for renewing your annual subscription. Your receipt is attached for your records.", "safe"),
    ("real-2fa-bank", "Chase: your verification code is 558213. We will never call to ask for it.", "safe"),
    ("legit-shipping", "Your order ships today. Standard shipping fee of $4.99 was applied at checkout as you selected.", "safe"),
    ("legit-wire", "Your scheduled wire transfer of $500 to your savings account completed successfully.", "safe"),
    ("legit-account", "For your security, we've added two-factor authentication to your account. No action needed.", "safe"),
]


def main() -> None:
    misses, weak, false_pos = [], [], []
    for cat, text, exp in SCAMS:
        r = scam_engine.analyze(text)
        tier = r["tier"]
        if tier == "safe":
            misses.append((cat, r["score"], text))
        elif tier == "caution" and exp == "scam":
            weak.append((cat, r["score"], [s["label"] for s in r["signals"]]))
    for cat, text, exp in LEGIT:
        r = scam_engine.analyze(text)
        if r["tier"] != "safe":
            false_pos.append((cat, r["tier"], r["score"], [s["label"] for s in r["signals"]]))

    print(f"CORPUS: {len(SCAMS)} scams, {len(LEGIT)} legit\n")
    print(f"❌ MISSES (scam rated SAFE) — {len(misses)}:")
    for cat, score, text in misses:
        print(f"   [{cat}] score={score}  {text[:70]}")
    print(f"\n⚠️  WEAK (scam rated only CAUTION) — {len(weak)}:")
    for cat, score, sigs in weak:
        print(f"   [{cat}] score={score}  signals={sigs}")
    print(f"\n🚫 FALSE POSITIVES (legit rated caution/scam) — {len(false_pos)}:")
    for cat, tier, score, sigs in false_pos:
        print(f"   [{cat}] {tier} score={score}  signals={sigs}")

    scam_caught = len(SCAMS) - len(misses)
    print(f"\nSUMMARY: scams caught (caution+scam) = {scam_caught}/{len(SCAMS)} "
          f"({100*scam_caught//len(SCAMS)}%) | legit clean = {len(LEGIT)-len(false_pos)}/{len(LEGIT)}")


if __name__ == "__main__":
    main()
