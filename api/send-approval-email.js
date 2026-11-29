const nodemailer = require("nodemailer");

const SUPABASE_URL = "https://hknjhcymnfiyzcowpkzf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_gj7qsqqZtVfUpoTIl4EWyQ_niJisnrV";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Admin sign-in required" });
    const token = auth.slice(7);

    const userResp = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + token }
    });
    if (!userResp.ok) return res.status(401).json({ error: "Admin session expired" });
    const user = await userResp.json();
    if ((user.email || "").toLowerCase() !== "pepmosaofficial@gmail.com") {
      return res.status(403).json({ error: "Not authorized" });
    }

    const id = String((req.body || {}).applicationId || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Invalid application" });

    const appResp = await fetch(SUPABASE_URL + "/rest/v1/admin_fee_applications?id=eq." + encodeURIComponent(id) + "&select=id,full_name,email,reference_no,status", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + token }
    });
    if (!appResp.ok) return res.status(403).json({ error: "Unable to verify approved application" });
    const rows = await appResp.json();
    const buyer = rows && rows[0];
    if (!buyer || buyer.status !== "accepted") return res.status(409).json({ error: "Application is not approved" });
    if (!buyer.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email)) {
      return res.status(400).json({ error: "Buyer email is missing or invalid" });
    }
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      return res.status(500).json({ error: "Gmail sender is not configured" });
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD }
    });
    const orderUrl = "https://pepmosaofficial.vercel.app/orders.html";
    const name = String(buyer.full_name || "PEPMOSA Buyer").replace(/[<>]/g, "");
    const ref = String(buyer.reference_no || "").replace(/[<>]/g, "");

    const html = `<!doctype html><html><body style="margin:0;padding:24px 10px;background:#fff4f8;font-family:Arial,sans-serif;color:#351326">
      <div style="max-width:620px;margin:auto;background:#fff;border:1px solid #f1bfd4;border-radius:20px;overflow:hidden">
        <div style="padding:28px 20px;text-align:center;background:linear-gradient(135deg,#7f123f,#bd276d)">
          <div style="font-family:Georgia,serif;font-size:38px;letter-spacing:5px;color:#fff;font-weight:bold">PEPMOSA</div>
          <div style="font-size:11px;letter-spacing:3px;color:#ffe3ef;margin-top:5px">O F F I C I A L</div>
          <div style="font-size:25px;margin-top:12px">♡</div>
        </div>
        <div style="padding:30px 28px">
          <div style="display:inline-block;background:#fce5ef;color:#97134d;border-radius:30px;padding:8px 14px;font-size:12px;font-weight:bold">✓ PAYMENT APPROVED</div>
          <h1 style="font-family:Georgia,serif;color:#941449;font-size:27px;margin:20px 0 12px">You're Approved, ${name}!</h1>
          <p style="font-size:15px;line-height:1.7">Your PEPMOSA Admin Fee payment has been reviewed and approved. You may now access your private order form.</p>
          <div style="margin:25px 0;padding:22px;background:#fff1f6;border:1px solid #f5c7da;border-radius:14px;text-align:center">
            <div style="font-size:12px;color:#8d5470;letter-spacing:1px;font-weight:bold">YOUR PRIVATE ORDER FORM</div>
            <a href="${orderUrl}" style="display:inline-block;margin:18px 0 10px;padding:16px 26px;background:#971449;color:#fff;text-decoration:none;border-radius:10px;font-weight:bold">OPEN MY ORDER FORM&nbsp; →</a>
            <div style="font-size:12px;color:#86566c">Reference: ${ref}</div>
          </div>
          <p style="font-size:14px;line-height:1.7">Use the same email address you submitted with your Admin Fee payment. The order form will verify your approval automatically. No OTP is required.</p>
          <p style="font-size:14px;line-height:1.7">Thank you for joining PEPMOSA Group Buy! ♡</p>
        </div>
        <div style="padding:18px;text-align:center;background:#fff8fb;border-top:1px solid #f5d7e4;color:#9b6b80;font-size:11px">PEPMOSA OFFICIAL · This email is intended for the approved buyer only.</div>
      </div></body></html>`;

    await transporter.sendMail({
      from: { name: "PEPMOSA OFFICIAL", address: process.env.GMAIL_USER },
      to: buyer.email,
      subject: "Your PEPMOSA Admin Fee is Approved! ♡",
      html,
      text: "Your PEPMOSA Admin Fee payment has been approved. Open your private order form: " + orderUrl + ". Use the same email address you submitted with your Admin Fee payment."
    });
    return res.status(200).json({ ok: true, sentTo: buyer.email });
  } catch (error) {
    console.error("PEPMOSA approval email error:", error);
    return res.status(500).json({ error: "Email could not be sent. Check Gmail configuration and try again." });
  }
};
