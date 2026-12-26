/*
 * Text of the Help, Privacy and Terms pages. Help describes how the service actually works and
 * is final. Privacy and Terms are a thorough DRAFT, written to match what this app actually does
 * (see server/src/config.js and the routes under server/src/routes for what is really collected,
 * stored and sent) — but they are not a substitute for review by a lawyer and the county and
 * state partners before the pilot goes live. Two places below are left as explicit brackets
 * for details only the operator can supply (hosting location, a named contact); do not remove
 * those brackets by inventing an answer.
 */
const PAGES = {
 "help": {
  "title": "Help",
  "lead": "How to send a report, check on it, and what to do when something goes wrong.",
  "sections": [
   [
    "Send a flood report",
    "<p>Today you report on this website, from a smartphone or a computer. SMS, USSD and voice calls are built but not connected to a phone network in South Sudan yet.</p><ul><li><b>This website or the app.</b> Sign in, press <b>Start your report</b>, then record a voice note or type a few words. Add a photo if you have one.</li><li><b>SMS from any phone (not open yet).</b> Send <b>FLOOD</b>, your payam, a number from 1 to 4 for how serious it is, then what you see, to <b>8080</b>. Example: <span class=\"code\">FLOOD KONGOR 3 water near homes</span></li><li><b>USSD (not open yet).</b> Dial the Gel Abor USSD code that your county office shares, choose <b>1 Report a flood</b> and follow the menu.</li><li><b>Voice note in any language.</b> County officials listen to the recording itself, so you can speak Dinka, Nuer, Arabic or English.</li></ul><p>How serious: 1 water on roads or fields, 2 paths cut or crops at risk, 3 water near homes, 4 homes flooded and people at risk.</p>"
   ],
   [
    "Check the status of your report",
    "<p>Every report gets a number such as GA-1042 and an 8-character verification code. You get an SMS each time the county updates your report.</p><p>To see the status at any time, open <b>My reports</b>. Once SMS reporting opens, you can also send <b>STATUS</b> and your report number or code to <b>8080</b>. Example: <span class=\"code\">STATUS GA-1042</span>.</p>"
   ],
   [
    "Check a receipt",
    "<p>Officials and aid workers can confirm that a receipt is real. Scan the QR code on the receipt, or type the code on the <a href=\"/verify\">Check a receipt</a> page.</p>"
   ],
   [
    "If the network drops",
    "<p>Reports sent from the app wait on your phone and send when the signal comes back and the app is open.</p>"
   ],
   [
    "If you are in danger now",
    "<p>Gel Abor passes reports to the county. It is not an emergency service and cannot promise rescue or aid. If water is rising around you, move children, older people and animals to higher ground first, and tell your chief or the nearest county office.</p>"
   ],
   [
    "Sign-in problems",
    "<p>Use <b>Forgot password?</b> on the sign-in page and a reset code will come to your phone by SMS. County and state staff who cannot sign in should ask the state administrator to check their account.</p>"
   ]
  ]
 },
 "privacy": {
  "title": "Privacy policy",
  "lead": "What Gel Abor collects, why, who can see it, and how long it is kept.",
  "sections": [
   [
    "What we collect",
    "<ul><li>Your phone number, so the county can send you updates. It is stored encrypted, never in plain text.</li><li>Your name, if you give it.</li><li>Your report: the voice note or text, photo if you add one, payam, how serious it is, and the time.</li><li>Your GPS position, only if you tap the button to add it. You can choose your payam from a list instead.</li><li>If you sign in with Google, your Google account ID and the email address Google gives us.</li><li>Basic technical records: when you signed in, and which county or state account made a change to a report (the audit log).</li></ul>"
   ],
   [
    "Who can use Gel Abor",
    "<p>Gel Abor is for people reporting or responding to flooding in Jonglei State. It is not aimed at children, and we do not knowingly collect data from a child reporting alone; a parent, guardian or community leader should report on a child's behalf if needed. By accepting these terms when you register, you confirm you are reporting in good faith on your own account.</p>"
   ],
   [
    "Why we collect it",
    "<p>Only to pass flood reports to the county authority, let them check and act on them, and tell you what happened to your report. We do not sell data, share it for marketing, or use it for advertising.</p>"
   ],
   [
    "Who can see it",
    "<ul><li><b>You</b> see your own reports.</li><li><b>Your county authority</b> sees reports from your county, including the voice note, the map position and your name. Your phone number is hidden, but an officer can show it after typing a reason, and that is logged.</li><li><b>State administrators</b> see reports from all counties, including the map position. Your phone number stays hidden from them.</li><li>Aid partners receive only totals and maps without names or phone numbers, unless the county agrees in writing.</li><li><b>Service providers who help us run Gel Abor</b>, strictly to do that job: our SMS gateway (Africa's Talking) to deliver text messages, and, if you use \"Continue with Google\", Google to confirm your sign-in. We do not let them use your data for anything else.</li><li>We disclose personal data to a court, the police or another authority only where South Sudanese law requires it, and we tell you first unless the law forbids that.</li></ul>"
   ],
   [
    "How long we keep it",
    "<p>Reports and their status history are kept while the county needs them to respond, and afterwards as part of the flood record for that area. During the pilot, a reporter's phone number and name are removed, or kept only in a form that cannot be traced back to you, three months after the pilot ends in your county, unless the county and the project agree in writing to keep the service running past that date. Audit log entries about how staff handled a report are kept for as long as the report is, so decisions can always be reviewed.</p>"
   ],
   [
    "How we protect it",
    "<p>Phone numbers are encrypted at rest and hidden on screen. Only your county authority can show a full number, and only after typing a reason that is logged. All traffic to the website and app uses HTTPS. Staff sign in with their own account and a password or Google sign-in, sessions time out after a period of inactivity, and every change to a report is recorded in an audit log that cannot be edited afterwards.</p>"
   ],
   [
    "Where your data is stored",
    "<p>Gel Abor's database and servers are run by the project on behalf of the Jonglei State authorities. <span class=\"small muted\">[Add the hosting location and, if it is outside South Sudan, the safeguards that apply to that transfer, before this goes live.]</span></p>"
   ],
   [
    "Your choices and how to raise a concern",
    "<p>You can ask your county office or the project team to see, correct or delete your data, or to stop SMS updates to your number. We will respond within a reasonable time and tell you if we cannot action a request and why (for example, because a report is still an open flood record). If you are not satisfied with how we have handled your data, you can also raise it with the county authority or the state administrator. <span class=\"small muted\">[Name a specific data-protection contact and how to reach them before this goes live.]</span></p>"
   ],
   [
    "Changes to this policy",
    "<p>We may update this policy as the pilot develops or as new counties join. We will post the new version here and change the date below; if a change meaningfully reduces your protection, we will also try to tell registered users by SMS.</p>"
   ]
  ]
 },
 "terms": {
  "title": "Terms of use",
  "lead": "The rules for using Gel Abor. By sending a report or creating an account, you agree to them.",
  "sections": [
   [
    "What Gel Abor is",
    "<p>Gel Abor is a flood reporting service for Jonglei State, piloted in Twic East. It passes reports from communities to the county authority and sends updates back by SMS. It is built and operated by the Gel Abor project on behalf of the county and state authorities who use it.</p>"
   ],
   [
    "Who can use it",
    "<p>Anyone reporting on flooding that affects Jonglei State can use Gel Abor: as a web, app, SMS, USSD or voice reporter, or, if the county or state authority has given you an account, as county or state staff. An account is personal to you and tied to one phone number; do not register with someone else's number without their knowledge, and do not create accounts to use the service for anything other than flood reporting and response.</p>"
   ],
   [
    "Not an emergency service",
    "<p>Sending a report does not guarantee that help will come, or when. Gel Abor cannot promise rescue, evacuation or aid, and reports may be delayed by network conditions or by how busy the county authority is. In danger, move to higher ground and contact your chief or county office directly; do not wait for a reply on Gel Abor.</p>"
   ],
   [
    "Report honestly",
    "<p>Only report what you have seen yourself or been told by someone you trust. False or repeated reports use up time and resources that are needed for real flooding, and can cause the county to misjudge how serious a situation is. We may close an account that sends false reports on purpose, or that is used to harass or mislead county or state staff.</p>"
   ],
   [
    "Staff accounts",
    "<p>County and state accounts are personal; do not share your password, and tell the state administrator immediately if you think someone else has access to your account. Use the reports, phone numbers and voice notes you see only for flood response, never for another purpose, and never copy them outside Gel Abor. Misusing an account, including looking up or sharing data you have no flood-response reason to see, can lead to the account being suspended while it is investigated, and closed if misuse is confirmed.</p>"
   ],
   [
    "If we suspend or close an account",
    "<p>We, or the county or state authority, may suspend or close an account for: sending reports known to be false, misusing staff access, repeated abuse of the service (including of other users or of SMS, USSD or voice channels), or where keeping the account open would put someone's safety or the service's security at risk. Where it is practical to do so, we will tell you why. If you think an account was closed in error, you can ask the state administrator, or the project team, to review it.</p>"
   ],
   [
    "Availability",
    "<p>The service depends on mobile networks, electricity and, for the map, an internet connection, and can be slow, degraded or unavailable at times for reasons outside our control. Normal SMS and data charges from your network may apply to using Gel Abor; we do not control or refund those charges.</p>"
   ],
   [
    "No warranty and limits on liability",
    "<p>Gel Abor is provided on an \"as is\" basis, without a promise that it will always be available, accurate or free of errors. To the extent South Sudanese law allows, the project and the authorities operating Gel Abor are not liable for loss, damage or injury arising from flooding itself, from a report being delayed, lost or acted on late, or from an outage of the service, the mobile network or the internet. Nothing in these terms limits liability that cannot be limited by law.</p>"
   ],
   [
    "Your reports and our use of them",
    "<p>You keep ownership of what you send. By sending a report, you allow the county authority, state administrators and the project team to use it, including the voice note, text, photo and location, to assess and respond to the flooding it describes, to compile situation reports, and, in a form that does not identify you, to improve the service and to share with aid partners.</p>"
   ],
   [
    "Governing law and disputes",
    "<p>These terms are governed by the laws of the Republic of South Sudan. If you have a dispute about the service, raise it first with your county authority or the state administrator so it can usually be resolved directly; if it cannot be, it is subject to the jurisdiction of the courts of South Sudan. <span class=\"small muted\">[Name a specific contact for unresolved disputes before this goes live.]</span></p>"
   ],
   [
    "Changes",
    "<p>These terms may change as the pilot develops. The latest version is always on this page, with the date below; continuing to use Gel Abor after a change means you accept the new terms.</p>"
   ]
  ]
 }
};

export default PAGES;
