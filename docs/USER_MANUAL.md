# ParkWise User Manual

## A. Administrator setup

### A1. Sign in
Open the application. Select **Administrator** on the login page and enter `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `server/.env`. On first sign-in, change the initial password in Profile & Security before using the rest of the workspace.

### A2. Create real parking inventory
Open **Parking Inventory**. Create a zone with a unique code, name, zone type and allowed roles. Add each bay individually. Set the bay's vehicle type, facilities, walking distance and hourly rate. Use ₹0 for free parking. Set operational status to Available, Maintenance or Unavailable. Reserved/Occupied/Priority states are derived from records and cannot be manually released.

### A3. Maintain institutional roster
In **Campus Directory**, add student roll number, official name, contact number, optional official email and department. Student registration compares the submitted USN/roll, name, contact number and official email (when present) against an active roster record. An exact match creates an active account and signs the student in immediately; individual admin approval is not required. Roster matching is a data check, not proof of physical identity or phone/email ownership.

### A4. Provision Faculty and Principal
Open **Faculty / Principal**. Enter the employee/institutional number, identity/contact details, initial password, registered vehicle and role-compatible dedicated bay. The system creates an active account, unique QR token and access code. Provide login details securely and ask the person to change the initial password. The pass appears in their Digital Passes page. Revoke the assignment if the role, vehicle or bay allocation changes.

### A5. Approve visitors and vehicles
Review visitor requests in the visitor queue. Check the host, purpose and visit date with the campus contact before approving or rejecting. New customer vehicles appear with Pending permits. Verify the registration details and update their permit to Active with an expiry date before the vehicle can be used in a reservation.

### A6. Review registrations and password recovery
In **Campus Directory**, maintain the multi-programme roster and deactivate obsolete records. New students with exact active-roster matches are activated automatically; use account suspension controls for accounts that need to be blocked. In **Password reset requests**, confirm the requester through the institution's normal process, then choose **Issue temporary password**. The password is displayed once to the administrator. Hand it to the account owner securely; the user must change it after signing in.

### A7. Entry terminal
Open **Gate Terminal** and scan/type a reservation QR token, priority QR token, access/reservation code or registration plate. Verify the displayed name, role and vehicle against the approaching vehicle, then record entry. The terminal has no checkout action.

### A8. Rules, violations and audit
Use **Eligibility Rules** to edit policy thresholds. Every change applies to subsequent checks and is audited. Review fine cases in **Violations & Fines**. Use **Notifications**, **Analytics** and **Audit Register** to review persistent system activity.

## B. Customer workflow

### B1. Register
Choose Student or Visitor. Faculty and Principal accounts are created by administration. Students enter the official USN/roll number and details matching an active approved roster entry; a match creates an active account and immediate session. Visitors enter host, purpose and visit date and wait for administrator approval.

### B2. Sign in and manage profile
Sign in through Customer mode after account activation. Edit personal name, email and department in **Edit profile**. Changing the contact number requires the current password. Password changes also require the current password. Forgot-password creates a request for campus administration; contact the campus office to complete recovery.

### B3. Register a vehicle
Open **My vehicles** and submit the plate, vehicle type, make/model and colour. Wait for an administrator to approve the permit. Only Active and unexpired permits are eligible for normal booking.

### B4. Reserve a bay
Choose **Reserve parking**. Select an approved vehicle, permitted zone, bay and start/end times. The list is refreshed for the chosen time window. The system evaluates all ten rules. If a rule fails, inspect the returned reason and correct the request. A ₹0 bay is confirmed immediately. A non-zero bay requires the configured Razorpay payment before the pass becomes active.

### B5. Use the QR pass
Open **Digital passes** and download the QR SVG or print/save the pass. Present it at the campus gate. The administrator's gate terminal validates the credential and records entry.

### B6. Declare exit
In **My reservations**, an occupied record may be marked as an exit declaration. This only records the customer's declaration. The bay remains blocked until the scheduled end plus exit grace and clearance buffer. The system does not use cameras/sensors and cannot prove physical departure.

### B7. Notifications and history
Open **Notifications** to review booking, approval, vehicle and lifecycle updates. Use **My reservations** to review upcoming, occupied, exit-declared and completed records.

## C. Time-window policy

For a reservation ending at 1:00 PM with 15 minutes exit grace and 15 minutes clearance, the register holds the bay through 1:30 PM. An exit declaration at noon does not release the bay early. The 1:30 PM scheduled close is a software allocation boundary, not verification that the physical vehicle has left.
