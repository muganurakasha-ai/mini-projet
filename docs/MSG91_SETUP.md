# ParkWise — MSG91 SMS OTP Setup (India)

ParkWise uses the MSG91 V5 SendOTP API for real SMS delivery. There is no fixed OTP, demo OTP, or SMS bypass.

## How the integration works

1. Express generates a cryptographically random six-digit OTP.
2. ParkWise stores only an HMAC hash, phone number, purpose, expiry and attempt counter in MySQL.
3. Express sends the same OTP to MSG91 using the V5 SendOTP endpoint and your MSG91 OTP template ID.
4. The customer enters the SMS code in ParkWise.
5. ParkWise verifies the submitted code against the HMAC hash in MySQL and consumes the challenge once.

MSG91 is the delivery provider. ParkWise remains authoritative for OTP verification, expiry, resend cooldown and maximum attempts. Do not configure a separate MSG91 OTP widget for this integration; the website uses its own registration/recovery screens and the backend SendOTP API.

## A. Create the MSG91 API credentials

1. Sign in or create an account at <https://control.msg91.com/>.
2. Open the account/API settings and copy the Auth Key. Treat it as a password.
3. Ensure the account has an active SMS route and sufficient SMS credits.

## B. Create the MSG91 OTP template

1. In the MSG91 panel, open **OTP → Templates → Add Template**.
2. Create a message containing the exact OTP placeholder `##OTP##`.
3. Recommended shared message:

   `ParkWise OTP: ##OTP##. Valid for 5 minutes. Use only on the ParkWise website. Do not share this code.`

4. Save it and copy the MSG91 OTP Template ID. The API `template_id` must be this MSG91 OTP template identifier.
5. Keep `OTP_EXPIRY_MINUTES=5` in the ParkWise `.env` while using this wording. If the institution approves different wording or validity, keep the DLT text and application expiry consistent.
6. Optional: create separate approved templates for registration, password recovery and mobile-number changes. See `docs/OTP_MESSAGES.md` for the exact copy and environment variable mapping.

## C. Complete applicable Indian DLT approvals

For production SMS to Indian mobile numbers, coordinate this step with the institution that owns the campus parking service. MSG91's India guidance describes entity registration, sender/header approval and approval of the SMS content template. OTP content is generally registered as **Service Implicit**. The telecom DLT registration template uses `{#var#}` as its variable placeholder; the MSG91 OTP template uses `##OTP##`. Map the approved DLT sender/header and content-template details to the MSG91 OTP/API configuration in the MSG91 panel.

A student's personal account may not be the correct legal entity for a real campus SMS sender. Ask the college's authorized representative/MSG91 support which entity documents and DLT principal-entity details must be used. Do not invent or reuse another organization's header or DLT ID.

Official guidance:

- MSG91 SendOTP V5 API: <https://docs.msg91.com/otp/sendotp>
- MSG91 create OTP template: <https://msg91.com/help/sendotp/where-to-find-the-sendotp-api-how-to-get-template-id>
- MSG91 India DLT registration: <https://msg91.com/help/dlt-registration-in-india/step-by-step-guide-to-implement-dlt-in-sms>
- MSG91 DLT content-template guidance: <https://msg91.com/help/dlt-registration-in-india/get-approval-for-your-sms-content-on-dlt-platform>

## D. Configure ParkWise

Open `server/.env` and set:

```dotenv
MSG91_AUTH_KEY=PASTE_YOUR_MSG91_AUTH_KEY
MSG91_OTP_TEMPLATE_ID=PASTE_YOUR_SHARED_MSG91_OTP_TEMPLATE_ID
MSG91_REGISTER_OTP_TEMPLATE_ID=
MSG91_PASSWORD_RESET_OTP_TEMPLATE_ID=
MSG91_PHONE_CHANGE_OTP_TEMPLATE_ID=
OTP_EXPIRY_MINUTES=5
OTP_RESEND_SECONDS=60
```

Do not add the Auth Key to React/Vite environment variables. Do not commit `server/.env` or send its contents to anyone.

## E. Restart and test

From the project root:

```powershell
# Stop the existing API process with Ctrl+C, then:
cd server
npm run dev
```

The API can start even when SMS is not configured, so admin setup remains possible. Customer registration, forgot-password and phone-number-change OTP requests deliberately return a configuration error until the MSG91 Auth Key and a shared or matching purpose-specific OTP template ID are present.

Run the provider-adapter unit tests from the project root:

```powershell
npm --prefix server test
```

These tests mock the HTTP response. They verify request construction and error handling; they do not send a real SMS. To test delivery, register using a phone number you control that is permitted by the MSG91 account, after the DLT/sender/template setup is approved.

## Troubleshooting

- **`Phone verification is not configured`:** ensure `MSG91_AUTH_KEY` and either the shared `MSG91_OTP_TEMPLATE_ID` or the matching purpose-specific template ID are set in the same `server/.env` used by the running API, then restart Express.
- **Authentication failure:** copy the Auth Key again from the correct MSG91 account/subaccount.
- **Invalid template:** ensure the ID is the OTP Template ID from **OTP → Templates**, not merely the operator's DLT content-template ID.
- **Template/DLT mismatch or blocked route:** check MSG91 SMS logs and the operator DLT mapping for the header and content-template ID.
- **Insufficient balance/account restrictions:** verify route activation, account approval and SMS credits with MSG91.
- Never paste the Auth Key, OTP or full `.env` into screenshots, chat or source control.
