# ParkWise OTP SMS message copy

This file contains the exact SMS text to create in the MSG91 dashboard. ParkWise does not compose the final SMS body in React: MSG91 sends the approved OTP template associated with the configured template ID.

## Recommended single shared OTP template

Use this one template first. It works for registration, password recovery and mobile-number changes, so only one MSG91 OTP Template ID is needed.

**Message body**

```text
ParkWise OTP: ##OTP##. Valid for 5 minutes. Use only on the ParkWise website. Do not share this code.
```

Required placeholder: `##OTP##` (exact spelling and case).

Keep `OTP_EXPIRY_MINUTES=5` in `server/.env` so the app expiry and the SMS wording agree. If the expiry is changed, update the template and applicable telecom DLT content template before sending production SMS.

## Optional purpose-specific templates

For a more explicit message, create three OTP templates in MSG91. Each template must contain `##OTP##` and must have the matching DLT approval/header mapping required for the campus entity.

### Account registration

```text
ParkWise registration OTP: ##OTP##. Valid for 5 minutes. Do not share this code.
```

Configure the resulting MSG91 OTP Template ID as `MSG91_REGISTER_OTP_TEMPLATE_ID`.

### Password recovery

```text
ParkWise password reset OTP: ##OTP##. Valid for 5 minutes. If not requested, ignore this SMS. Do not share this code.
```

Configure the resulting MSG91 OTP Template ID as `MSG91_PASSWORD_RESET_OTP_TEMPLATE_ID`.

### Mobile-number change

```text
ParkWise mobile change OTP: ##OTP##. Valid for 5 minutes. If not requested, secure your account. Do not share this code.
```

Configure the resulting MSG91 OTP Template ID as `MSG91_PHONE_CHANGE_OTP_TEMPLATE_ID`.

When a purpose-specific ID is blank, ParkWise falls back to the shared `MSG91_OTP_TEMPLATE_ID`. If the shared ID is also blank, that OTP flow is disabled and the API returns a configuration error. No fixed or demo OTP is used.

## MSG91 setup checklist

1. Create the OTP template under **OTP → Templates** in the MSG91 dashboard.
2. Use the exact `##OTP##` placeholder.
3. Copy the OTP Template ID (not only the DLT content-template ID).
4. Complete the applicable Indian DLT entity, header/sender and content-template approvals with the college's authorized representative.
5. Add the Auth Key and template ID(s) to `server/.env` only.
6. Restart Express after editing `.env`.
7. Test delivery to a mobile number you control and confirm the message is received. An API `type: success` response means MSG91 accepted the request; it is not proof that the handset received the SMS.

## ParkWise verification behavior

- Express generates a cryptographically random six-digit code.
- MySQL stores only the HMAC hash, phone, purpose, expiry and attempt count.
- MSG91 delivers the code using the configured OTP template.
- The code expires after the configured period (default five minutes).
- Resend cooldown is enforced by the API and shown as a countdown in the interface (default 60 seconds).
- Verification is single-use, with a maximum of five attempts per challenge.
- Registration, password recovery and mobile-number changes use distinct purposes. A code from one purpose cannot verify another.
- The forgot-password response is deliberately non-enumerating: the UI does not reveal whether a phone number belongs to an account.

Never share the Auth Key, an OTP, a completed `.env` file or a screenshot containing credentials.
