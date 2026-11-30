const nodemailer=require("nodemailer");
const SUPABASE_URL="https://hknjhcymnfiyzcowpkzf.supabase.co";
const SUPABASE_ANON_KEY="sb_publishable_gj7qsqqZtVfUpoTIl4EWyQ_niJisnrV";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 try{
  const auth=req.headers.authorization||"";
  if(!auth.startsWith("Bearer "))return res.status(401).json({error:"Admin sign-in required"});
  const token=auth.slice(7);
  const ur=await fetch(SUPABASE_URL+"/auth/v1/user",{headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+token}});
  if(!ur.ok)return res.status(401).json({error:"Admin session expired"});
  const user=await ur.json();
  if((user.email||"").toLowerCase()!=="pepmosaofficial@gmail.com")return res.status(403).json({error:"Not authorized"});
  if(!process.env.GMAIL_USER||!process.env.GMAIL_APP_PASSWORD)return res.status(500).json({error:"Gmail sender is not configured"});
  const id=String((req.body||{}).orderId||"");
  if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid order"});
  const pr=await fetch(SUPABASE_URL+"/rest/v1/rpc/admin_prepare_final_payment",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({p_order_id:id})});
  const data=await pr.json();
  if(!pr.ok)return res.status(400).json({error:data.message||data.error||"Could not prepare final payment"});
  if(!data.email)return res.status(400).json({error:"Buyer email is missing"});
  const url="https://pepmosaofficial.vercel.app/final-payment.html?token="+encodeURIComponent(data.token);
  const lines=(data.items||[]).map(i=>'<tr><td style="padding:10px;border-bottom:1px solid #f2d5e1">'+esc(i.product_name)+'</td><td style="padding:10px;text-align:center;border-bottom:1px solid #f2d5e1">'+Number(i.quantity)+'</td><td style="padding:10px;text-align:right;border-bottom:1px solid #f2d5e1">₱'+Number(i.line_total).toLocaleString("en-PH",{minimumFractionDigits:2})+'</td></tr>').join("");
  const html=`<!doctype html><html><body style="margin:0;padding:24px 10px;background:#fff4f8;font-family:Arial,sans-serif;color:#351326"><div style="max-width:640px;margin:auto;background:#fff;border:1px solid #f1bfd4;border-radius:20px;overflow:hidden"><div style="padding:28px;text-align:center;background:linear-gradient(135deg,#7f123f,#bd276d)"><div style="font-family:Georgia,serif;font-size:38px;letter-spacing:5px;color:#fff;font-weight:bold">PEPMOSA</div><div style="font-size:11px;letter-spacing:3px;color:#ffe3ef">O F F I C I A L</div><h1 style="color:#fff;font-size:23px;margin:18px 0 0">FINAL PAYMENT NOTICE</h1></div><div style="padding:28px"><p>Hi ${esc(data.name||"PEPMOSA Buyer")},</p><p>Your order summary is ready. Please review the details and complete your final payment using the QR code on your private payment page.</p><div style="background:#fff5f9;border:1px solid #f2c8da;border-radius:14px;padding:16px"><b style="color:#941449">ORDER ${String(data.order_number).padStart(3,"0")}</b><table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr><th style="text-align:left;padding:9px;background:#941449;color:#fff">PRODUCT</th><th style="padding:9px;background:#941449;color:#fff">QTY</th><th style="text-align:right;padding:9px;background:#941449;color:#fff">AMOUNT</th></tr></thead><tbody>${lines}</tbody></table><p style="display:flex;justify-content:space-between">Products: <b>₱${Number(data.subtotal).toLocaleString("en-PH",{minimumFractionDigits:2})}</b></p><p>Shipping (${esc(data.shipping_region||"Not selected")}): <b>₱${Number(data.shipping_fee).toLocaleString("en-PH",{minimumFractionDigits:2})}</b></p><div style="border-top:2px solid #e8b2c9;padding-top:14px;font-size:20px;color:#941449"><b>TOTAL DUE: ₱${Number(data.total).toLocaleString("en-PH",{minimumFractionDigits:2})}</b></div></div><div style="text-align:center;margin:25px 0"><a href="${url}" style="display:inline-block;padding:16px 26px;background:#971449;color:#fff;text-decoration:none;border-radius:10px;font-weight:bold">OPEN FINAL PAYMENT PAGE →</a></div><p style="font-size:13px;line-height:1.7;color:#775365">Your payment page contains the PEPMOSA payment QR code and a secure form to upload your payment proof. Your order will be marked PAID only after admin verification.</p><p>Thank you,<br><b>PEPMOSA Official</b></p></div></div></body></html>`;
  const transporter=nodemailer.createTransport({service:"gmail",auth:{user:process.env.GMAIL_USER,pass:process.env.GMAIL_APP_PASSWORD}});
  await transporter.sendMail({from:'"PEPMOSA Official" <'+process.env.GMAIL_USER+">",to:data.email,subject:"PEPMOSA Final Payment — Order "+String(data.order_number).padStart(3,"0"),html});
  const mr=await fetch(SUPABASE_URL+"/rest/v1/rpc/admin_mark_final_payment_email_sent",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({p_order_id:id})});
  if(!mr.ok){const md=await mr.json().catch(()=>({}));throw new Error(md.message||md.error||"Email was sent, but the dashboard email status could not be updated. Please refresh and retry.");}
  return res.status(200).json({ok:true,sentTo:data.email,orderNumber:data.order_number});
 }catch(e){return res.status(500).json({error:e.message||"Unexpected server error"});}
};