import { useState, useEffect } from 'react';
import {
  Stethoscope, ArrowRight, RefreshCw, Loader2, Shield, AlertTriangle,
  CheckCircle2, Clock, Sparkles, Activity, Heart, Brain, Eye, Bone,
  Baby, Pill, User, ChevronRight, AlertCircle, FileWarning,
  Check, X, Leaf, Dumbbell, Apple, Lightbulb, Info, Download
} from 'lucide-react';

export default function MedicalTriageApp() {
  const [step, setStep] = useState('welcome'); // welcome, intake, conversation, loading, result
  const [patientInfo, setPatientInfo] = useState({ age: '', gender: '', symptoms: '' });
  const [conversation, setConversation] = useState([]); // [{role, content}]
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [currentAnswer, setCurrentAnswer] = useState('');
  const [questionCount, setQuestionCount] = useState(0);
  const [triageResult, setTriageResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const SYSTEM_PROMPT = `You are MedTriage, a medical symptom triage assistant. Your role:
1. Ask 2-3 focused follow-up questions (one at a time)
2. Then provide a complete triage assessment with urgency, specialist, and helpful guidance

STRICT SAFETY RULES:
- NEVER diagnose specific diseases or conditions
- NEVER recommend prescription medications (antibiotics, blood pressure drugs, steroids, etc.)
- For "emergency" or "urgent" urgency: medicines, homeRemedies, and exercises MUST be empty arrays [] — do not delay professional care with self-treatment
- For "routine" or "self-care" urgency: you SHOULD suggest 1-3 relevant OTC options (paracetamol, ORS, antacids, saline rinse, throat lozenges, etc.) with usage notes — only return empty [] if no OTC is genuinely appropriate
- Always include "consult a pharmacist" or "follow package directions" reminders for OTC items
- Ask ONE clear question at a time
- After 2-3 follow-up questions, return the final triage

You MUST respond in valid JSON only. No markdown, no backticks, no text before/after.

Follow-up question format:
{"type":"question","question":"...","reason":"<brief, max 12 words>"}

Final triage format (ALL fields required, arrays may be empty per rules above):
{
  "type":"triage",
  "urgency":"emergency"|"urgent"|"routine"|"self-care",
  "urgencyLabel":"<short e.g. 'Go to ER Now' or 'See Doctor This Week'>",
  "specialist":"<e.g. General Physician, Cardiologist, Dermatologist>",
  "specialistIcon":"heart"|"brain"|"eye"|"bone"|"baby"|"stethoscope"|"activity",
  "summary":"<2-3 sentence assessment>",
  "redFlags":["<3-4 warning signs>"],
  "nextSteps":["<3-4 immediate steps>"],
  "dos":["<3-5 helpful actions to take>"],
  "donts":["<3-5 things to avoid>"],
  "medicines":[{"name":"<OTC name>","purpose":"<what it helps>","note":"<dosing reminder + pharmacist note>"}],
  "homeRemedies":["<2-4 simple home remedies if appropriate>"],
  "exercises":[{"name":"<exercise>","description":"<how to do it briefly>"}],
  "lifestyle":["<2-4 diet & lifestyle tips>"]
}

CRITICAL: medicines/homeRemedies/exercises must be empty [] for emergency or urgent cases.
Exercises only relevant for musculoskeletal/posture/mild conditions — empty [] otherwise.

Urgency guidelines:
- emergency: chest pain with cardiac signs, breathing difficulty, stroke (FAST), severe bleeding, loss of consciousness, severe head injury, anaphylaxis
- urgent: high persistent fever, severe pain, infection signs, persistent vomiting, dehydration, significant injury — same-day care
- routine: mild persistent symptoms, chronic mild issues — within 1 week
- self-care: minor symptoms, common cold, mild aches — home management with monitoring`;

  const callTriageAPI = async (messages) => {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
headers: {
        "Content-Type": "application/json",
        "x-api-key": import.meta.env.VITE_ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },      body: JSON.stringify({
model: "claude-haiku-4-5-20251001",        max_tokens: 1000,
        system: SYSTEM_PROMPT,
        messages: messages,
      })
    });
    if (!response.ok) throw new Error(`API error: ${response.status}`);
    const data = await response.json();
    const textBlock = data.content.find(b => b.type === "text");
    if (!textBlock) throw new Error("No text in response");
    const cleaned = textBlock.text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    return JSON.parse(cleaned);
  };

  const startTriage = async () => {
    setError(null);
    setLoading(true);
    setStep('loading');
    const initialMessage = {
      role: "user",
      content: `Patient details:\n- Age: ${patientInfo.age}\n- Gender: ${patientInfo.gender}\n- Chief complaint: ${patientInfo.symptoms}\n\nAsk your first follow-up question.`
    };
    const newConvo = [initialMessage];
    setConversation(newConvo);
    try {
      const result = await callTriageAPI(newConvo);
      if (result.type === "question") {
        setCurrentQuestion(result);
        setQuestionCount(1);
        setStep('conversation');
      } else if (result.type === "triage") {
        setTriageResult(result);
        setStep('result');
      }
    } catch (e) {
      setError("Couldn't connect to the AI. Please try again.");
      setStep('intake');
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async () => {
    if (!currentAnswer.trim()) return;
    setError(null);
    setLoading(true);
    const updatedConvo = [
      ...conversation,
      { role: "assistant", content: JSON.stringify(currentQuestion) },
      { role: "user", content: currentAnswer.trim() }
    ];
    setConversation(updatedConvo);
    setCurrentAnswer('');
    setStep('loading');
    try {
      const result = await callTriageAPI(updatedConvo);
      if (result.type === "question" && questionCount < 3) {
        setCurrentQuestion(result);
        setQuestionCount(questionCount + 1);
        setStep('conversation');
      } else if (result.type === "triage") {
        setTriageResult(result);
        setStep('result');
      } else {
        // Force triage after 3 questions
        const forceTriage = [...updatedConvo, { role: "user", content: "Please provide the final triage assessment now." }];
        const finalResult = await callTriageAPI(forceTriage);
        setTriageResult(finalResult);
        setStep('result');
      }
    } catch (e) {
      setError("Couldn't process your answer. Please try again.");
      setStep('conversation');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setStep('welcome');
    setPatientInfo({ age: '', gender: '', symptoms: '' });
    setConversation([]);
    setCurrentQuestion(null);
    setCurrentAnswer('');
    setQuestionCount(0);
    setTriageResult(null);
    setError(null);
  };

  const exportToPDF = () => {
    if (!triageResult) return;

    const escapeHTML = (str) => {
      if (str == null) return '';
      return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    };

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const reportId = 'MT-' + Date.now().toString().slice(-6);

    const urgencyColors = { emergency: '#7A1F2B', urgent: '#B85C2A', routine: '#8A6D3B', 'self-care': '#3D6B5C' };
    const urgencyLabels = { emergency: 'EMERGENCY', urgent: 'URGENT', routine: 'ROUTINE', 'self-care': 'SELF-CARE' };
    const uColor = urgencyColors[triageResult.urgency] || '#8A6D3B';
    const uLabel = urgencyLabels[triageResult.urgency] || 'ASSESSMENT';

    const r = triageResult;
    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>MedTriage Report ${reportId}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Helvetica Neue',Arial,sans-serif;color:#1F2A24;background:#fff;padding:32px;max-width:780px;margin:0 auto;line-height:1.5;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.serif{font-family:Georgia,'Times New Roman',serif}
.head{border-bottom:2px solid #1F2A24;padding-bottom:18px;margin-bottom:24px}
.head-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
.brand{display:flex;gap:12px;align-items:center}
.brand-icon{width:40px;height:40px;background:#2D4A3E;color:#fff;border-radius:8px;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;font-size:22px;font-weight:600}
.brand-name{font-family:Georgia,serif;font-size:22px;font-weight:600;line-height:1}
.brand-sub{font-size:10px;text-transform:uppercase;letter-spacing:.15em;color:#6B6354;margin-top:3px}
.meta{font-size:11px;color:#6B6354;text-align:right;line-height:1.5}
.patient{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:16px}
.lbl{font-size:9px;text-transform:uppercase;letter-spacing:.12em;color:#8A6D3B;margin-bottom:3px}
.val{font-size:14px;font-weight:500;color:#1F2A24}
.complaint{margin-top:14px;font-size:13px;color:#4A4338;font-style:italic;line-height:1.6}
.urg{padding:22px;border-radius:14px;color:#fff;margin-bottom:14px;background:${uColor};-webkit-print-color-adjust:exact;print-color-adjust:exact}
.urg-lbl{font-size:10px;text-transform:uppercase;letter-spacing:.18em;opacity:.75;font-weight:600}
.urg-ttl{font-family:Georgia,serif;font-size:24px;font-weight:500;margin:4px 0 10px}
.urg-sum{font-size:14px;line-height:1.6;opacity:.95}
.card{padding:18px;border-radius:14px;border:1px solid #D8D1C2;background:#fff;break-inside:avoid;page-break-inside:avoid;margin-bottom:14px}
.card-lbl{font-size:10px;text-transform:uppercase;letter-spacing:.15em;margin-bottom:6px;font-weight:600}
.card-ttl{font-family:Georgia,serif;font-size:18px;font-weight:500;color:#1F2A24;margin-bottom:10px}
.spec{display:flex;align-items:center;gap:14px}
.spec-icon{width:48px;height:48px;border-radius:50%;background:#EDE6D5;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;font-size:22px;color:#2D4A3E;font-weight:600;flex-shrink:0}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}
ul.lst{list-style:none}
ul.lst li{font-size:13px;line-height:1.55;margin-bottom:7px;padding-left:14px;position:relative;color:#4A4338}
ul.lst li::before{content:'•';position:absolute;left:0;font-weight:bold}
.med{padding:11px;border-radius:8px;background:#F4F0E8;margin-bottom:9px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.med-name{font-family:Georgia,serif;font-weight:600;font-size:15px;display:flex;justify-content:space-between;align-items:center}
.med-tag{font-size:9px;background:#EDE6D5;padding:2px 7px;border-radius:10px;color:#6B6354;font-family:'Helvetica Neue',sans-serif;font-weight:400;letter-spacing:.05em}
.med-for{font-size:12px;color:#4A4338;margin-top:5px}
.med-note{font-size:11px;color:#6B6354;margin-top:5px;padding-top:6px;border-top:1px solid #E0DCC9;line-height:1.5}
.ex{padding:11px;border-radius:8px;background:#F4F0E8;margin-bottom:9px;display:flex;gap:12px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ex-n{font-family:Georgia,serif;font-size:22px;font-weight:600;color:#2D4A3E;line-height:1;flex-shrink:0}
.ex-name{font-family:Georgia,serif;font-weight:600;font-size:14px;margin-bottom:2px}
.ex-desc{font-size:12px;color:#4A4338;line-height:1.5}
.warn{padding:12px;background:#FAE9D4;border:1px solid #E8C896;border-radius:10px;font-size:11px;line-height:1.55;color:#5C3A14;margin-bottom:14px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.foot{text-align:center;margin-top:28px;font-size:9px;letter-spacing:.18em;text-transform:uppercase;color:#8A8071}
.btn{position:fixed;top:14px;right:14px;padding:11px 20px;background:#1F2A24;color:#fff;border:0;border-radius:100px;font-weight:500;cursor:pointer;font-size:13px;font-family:inherit;box-shadow:0 4px 12px rgba(0,0,0,.15)}
.hint{position:fixed;top:60px;right:14px;padding:8px 14px;background:#FAE9D4;color:#5C3A14;border-radius:8px;font-size:11px;max-width:240px;border:1px solid #E8C896}
@media print{.btn,.hint{display:none!important}@page{margin:1.2cm}body{padding:0;max-width:none}}
</style></head><body>
<button class="btn" onclick="window.print()">📄 Save as PDF</button>
<div class="hint">Click the button above, then choose <strong>"Save as PDF"</strong> in your browser's print dialog.</div>

<div class="head">
  <div class="head-top">
    <div class="brand">
      <div class="brand-icon">M</div>
      <div><div class="brand-name">MedTriage</div><div class="brand-sub">Assessment Report</div></div>
    </div>
    <div class="meta"><div>${dateStr}</div><div>${timeStr}</div></div>
  </div>
  <div class="patient">
    <div><div class="lbl">Age</div><div class="val">${escapeHTML(patientInfo.age)} years</div></div>
    <div><div class="lbl">Gender</div><div class="val">${escapeHTML(patientInfo.gender)}</div></div>
    <div><div class="lbl">Report ID</div><div class="val">${reportId}</div></div>
  </div>
  <div style="margin-top:12px"><div class="lbl">Chief Complaint</div><div class="complaint">"${escapeHTML(patientInfo.symptoms)}"</div></div>
</div>

<div class="urg">
  <div class="urg-lbl">${uLabel}</div>
  <div class="urg-ttl">${escapeHTML(r.urgencyLabel)}</div>
  <div class="urg-sum">${escapeHTML(r.summary)}</div>
</div>

<div class="card spec">
  <div class="spec-icon">+</div>
  <div><div class="lbl">Recommended Specialist</div><div class="card-ttl" style="margin:0">${escapeHTML(r.specialist)}</div></div>
</div>

<div class="grid2">
  <div class="card">
    <div class="card-lbl" style="color:#B85C2A">⚠ WATCH OUT FOR</div>
    <ul class="lst">${(r.redFlags || []).map(f => `<li>${escapeHTML(f)}</li>`).join('')}</ul>
  </div>
  <div class="card">
    <div class="card-lbl" style="color:#3D6B5C">✓ WHAT TO DO NOW</div>
    <ul class="lst">${(r.nextSteps || []).map((s, i) => `<li>${i + 1}. ${escapeHTML(s)}</li>`).join('')}</ul>
  </div>
</div>

${(r.dos?.length > 0 || r.donts?.length > 0) ? `<div class="grid2">
  ${r.dos?.length > 0 ? `<div class="card"><div class="card-lbl" style="color:#3D6B5C">✓ DO THIS</div><ul class="lst">${r.dos.map(d => `<li>${escapeHTML(d)}</li>`).join('')}</ul></div>` : ''}
  ${r.donts?.length > 0 ? `<div class="card"><div class="card-lbl" style="color:#7A1F2B">✗ AVOID THIS</div><ul class="lst">${r.donts.map(d => `<li>${escapeHTML(d)}</li>`).join('')}</ul></div>` : ''}
</div>` : ''}

${r.medicines?.length > 0 ? `<div class="card">
  <div class="card-lbl" style="color:#8A6D3B">COMMON OTC OPTIONS</div>
  <div class="card-ttl">You could consider</div>
  ${r.medicines.map(m => `<div class="med"><div class="med-name">${escapeHTML(m.name)}<span class="med-tag">OTC</span></div><div class="med-for"><strong>For:</strong> ${escapeHTML(m.purpose)}</div><div class="med-note">${escapeHTML(m.note)}</div></div>`).join('')}
  <div class="warn" style="margin-top:10px;margin-bottom:0"><strong>Important:</strong> Ask your pharmacist before taking anything if you're pregnant, breastfeeding, on other medications, or have allergies/chronic conditions.</div>
</div>` : ''}

${r.homeRemedies?.length > 0 ? `<div class="card">
  <div class="card-lbl" style="color:#8A6D3B">NATURAL CARE</div>
  <div class="card-ttl">Home remedies that may help</div>
  <ul class="lst">${r.homeRemedies.map(h => `<li>${escapeHTML(h)}</li>`).join('')}</ul>
</div>` : ''}

${r.exercises?.length > 0 ? `<div class="card">
  <div class="card-lbl" style="color:#8A6D3B">MOVEMENT</div>
  <div class="card-ttl">Suggested exercises</div>
  ${r.exercises.map((ex, i) => `<div class="ex"><div class="ex-n">${i + 1}</div><div><div class="ex-name">${escapeHTML(ex.name)}</div><div class="ex-desc">${escapeHTML(ex.description)}</div></div></div>`).join('')}
  <div style="margin-top:8px;font-size:11px;font-style:italic;color:#6B6354">Stop if you feel sharp pain or worsening symptoms.</div>
</div>` : ''}

${r.lifestyle?.length > 0 ? `<div class="card">
  <div class="card-lbl" style="color:#8A6D3B">LIFESTYLE &amp; DIET</div>
  <div class="card-ttl">Small changes that help</div>
  <ul class="lst">${r.lifestyle.map(l => `<li>${escapeHTML(l)}</li>`).join('')}</ul>
</div>` : ''}

<div class="warn"><strong>Important:</strong> This is an AI-generated suggestion, not a medical diagnosis. Symptoms can have many causes — please consult a qualified doctor for proper evaluation, especially if symptoms worsen or persist.</div>

<div class="foot">© 2026 MedTriage · Not a substitute for professional medical advice</div>

<script>setTimeout(function(){try{window.print()}catch(e){}},600);</script>
</body></html>`;

    // Open the report in a new tab — print dialog auto-opens there
    const newTab = window.open('', '_blank');
    if (newTab) {
      newTab.document.open();
      newTab.document.write(html);
      newTab.document.close();
    } else {
      // Pop-up blocked — fall back to downloading the HTML file
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `MedTriage-Report-${reportId}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      alert('Pop-up was blocked, so the report has been downloaded as an HTML file. Open it in your browser to save as PDF.');
    }
  };

  const urgencyStyles = {
    emergency: { bg: '#7A1F2B', text: '#FFF', accent: '#E94560', icon: AlertTriangle, label: 'EMERGENCY' },
    urgent: { bg: '#B85C2A', text: '#FFF', accent: '#F08A4B', icon: AlertCircle, label: 'URGENT' },
    routine: { bg: '#8A6D3B', text: '#FFF', accent: '#D4A95C', icon: Clock, label: 'ROUTINE' },
    'self-care': { bg: '#3D6B5C', text: '#FFF', accent: '#7AAE9B', icon: CheckCircle2, label: 'SELF-CARE' }
  };

  const specialistIcons = {
    heart: Heart, brain: Brain, eye: Eye, bone: Bone,
    baby: Baby, stethoscope: Stethoscope, activity: Activity
  };

  return (
    <div className="min-h-screen w-full" style={{ background: '#F4F0E8', fontFamily: "'DM Sans', system-ui, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=DM+Sans:wght@400;500;600;700&display=swap');
        .serif { font-family: 'Fraunces', Georgia, serif; font-optical-sizing: auto; }
        .grain::before {
          content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0.4;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3'/%3E%3CfeColorMatrix values='0 0 0 0 0.4 0 0 0 0 0.35 0 0 0 0 0.25 0 0 0 0.08 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
        }
        @keyframes pulse-soft { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
        @keyframes slide-up { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
        .fade-in { animation: slide-up 0.5s ease-out forwards; }
        @keyframes ekg {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        .ekg-line { animation: ekg 2s linear infinite; }
        .print-only { display: none; }
        @media print {
          .no-print { display: none !important; }
          .print-only { display: block !important; }
          body, .min-h-screen { background: white !important; }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
          @page { margin: 1.5cm; }
          .rounded-2xl, .rounded-xl { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      {/* Persistent Header */}
      <header className="relative border-b no-print" style={{ borderColor: '#D8D1C2', background: 'rgba(244, 240, 232, 0.95)', backdropFilter: 'blur(8px)' }}>
        <div className="max-w-3xl mx-auto px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: '#2D4A3E' }}>
              <Stethoscope size={18} color="#F4F0E8" strokeWidth={2} />
            </div>
            <div>
              <div className="serif text-lg leading-none" style={{ color: '#1F2A24', fontWeight: 600 }}>MedTriage</div>
              <div className="text-[10px] tracking-widest uppercase" style={{ color: '#6B6354' }}>Symptom Triage Assistant</div>
            </div>
          </div>
          {step !== 'welcome' && (
            <button onClick={reset} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full hover:opacity-70 transition" style={{ color: '#6B6354', border: '1px solid #D8D1C2' }}>
              <RefreshCw size={12} /> Restart
            </button>
          )}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-8">

        {/* ─── WELCOME ─── */}
        {step === 'welcome' && (
          <div className="fade-in">
            <div className="mb-2 inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full" style={{ background: '#E6E0CF', color: '#6B6354' }}>
              <Sparkles size={11} /> Smart symptom guidance
            </div>
            <h1 className="serif text-5xl md:text-6xl leading-none mb-4 mt-3" style={{ color: '#1F2A24', fontWeight: 500, letterSpacing: '-0.02em' }}>
              Not sure if you<br/>need a doctor?
            </h1>
            <p className="text-base md:text-lg leading-relaxed max-w-xl mb-8" style={{ color: '#4A4338' }}>
              Tell us your symptoms. Answer a few quick questions. We'll suggest <em className="serif">how urgent</em> it is and which type of doctor to see — no diagnosis, no prescriptions.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8">
              {[
                { n: '01', t: 'Share', d: 'Age, gender, what you\'re feeling.' },
                { n: '02', t: 'Clarify', d: 'Answer 2–3 quick follow-up questions.' },
                { n: '03', t: 'Triage', d: 'Get urgency level + which specialist.' }
              ].map(s => (
                <div key={s.n} className="p-4 rounded-xl" style={{ background: '#EDE6D5', border: '1px solid #D8D1C2' }}>
                  <div className="serif text-xs mb-2" style={{ color: '#8A6D3B' }}>{s.n}</div>
                  <div className="serif text-xl mb-1" style={{ color: '#1F2A24', fontWeight: 500 }}>{s.t}</div>
                  <div className="text-xs leading-relaxed" style={{ color: '#6B6354' }}>{s.d}</div>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl flex gap-3 mb-8" style={{ background: '#FAE9D4', border: '1px solid #E8C896' }}>
              <FileWarning size={20} color="#8A4F1A" className="flex-shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed" style={{ color: '#5C3A14' }}>
                <strong>Important reminder.</strong> This tool offers informational guidance only and does not replace consultation with a qualified doctor. In a real emergency, please call your local emergency number immediately.
              </div>
            </div>

            <button
              onClick={() => setStep('intake')}
              className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-full text-base font-medium transition hover:opacity-90"
              style={{ background: '#1F2A24', color: '#F4F0E8' }}
            >
              Begin Assessment <ArrowRight size={18} />
            </button>
          </div>
        )}

        {/* ─── INTAKE FORM ─── */}
        {step === 'intake' && (
          <div className="fade-in">
            <div className="text-xs tracking-widest uppercase mb-2" style={{ color: '#8A6D3B' }}>Step 1 of 2</div>
            <h2 className="serif text-3xl md:text-4xl mb-2" style={{ color: '#1F2A24', fontWeight: 500 }}>Tell us about you</h2>
            <p className="text-sm mb-8" style={{ color: '#6B6354' }}>Your information is not stored anywhere.</p>

            {error && (
              <div className="mb-5 p-3 rounded-lg text-sm flex items-center gap-2" style={{ background: '#F5D6D6', color: '#7A1F2B' }}>
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <div className="space-y-6">
              <div>
                <label className="block text-xs tracking-wider uppercase mb-2" style={{ color: '#6B6354' }}>Age</label>
                <input
                  type="number" min="1" max="120"
                  value={patientInfo.age}
                  onChange={(e) => setPatientInfo({ ...patientInfo, age: e.target.value })}
                  placeholder="e.g. 24"
                  className="w-full px-4 py-3 rounded-lg text-base outline-none transition"
                  style={{ background: '#FFF', border: '1px solid #D8D1C2', color: '#1F2A24' }}
                />
              </div>

              <div>
                <label className="block text-xs tracking-wider uppercase mb-2" style={{ color: '#6B6354' }}>Gender</label>
                <div className="grid grid-cols-3 gap-2">
                  {['Male', 'Female', 'Other'].map(g => (
                    <button
                      key={g}
                      onClick={() => setPatientInfo({ ...patientInfo, gender: g })}
                      className="px-4 py-3 rounded-lg text-sm font-medium transition"
                      style={{
                        background: patientInfo.gender === g ? '#1F2A24' : '#FFF',
                        color: patientInfo.gender === g ? '#F4F0E8' : '#1F2A24',
                        border: '1px solid ' + (patientInfo.gender === g ? '#1F2A24' : '#D8D1C2')
                      }}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs tracking-wider uppercase mb-2" style={{ color: '#6B6354' }}>What's bothering you today?</label>
                <textarea
                  rows={4}
                  value={patientInfo.symptoms}
                  onChange={(e) => setPatientInfo({ ...patientInfo, symptoms: e.target.value })}
                  placeholder="Describe your main symptoms... e.g. 'sharp pain in my lower right abdomen since this morning, getting worse'"
                  className="w-full px-4 py-3 rounded-lg text-base outline-none resize-none transition leading-relaxed"
                  style={{ background: '#FFF', border: '1px solid #D8D1C2', color: '#1F2A24' }}
                />
              </div>

              <button
                onClick={startTriage}
                disabled={!patientInfo.age || !patientInfo.gender || !patientInfo.symptoms.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded-full text-base font-medium transition disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90"
                style={{ background: '#1F2A24', color: '#F4F0E8' }}
              >
                Continue <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}

        {/* ─── LOADING ─── */}
        {step === 'loading' && (
          <div className="fade-in flex flex-col items-center justify-center py-20">
            <div className="relative w-20 h-20 mb-6">
              <div className="absolute inset-0 rounded-full" style={{ background: '#2D4A3E' }}></div>
              <div className="absolute inset-0 rounded-full animate-ping" style={{ background: '#2D4A3E', opacity: 0.3 }}></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <Activity size={32} color="#F4F0E8" />
              </div>
            </div>
            <div className="serif text-2xl mb-1" style={{ color: '#1F2A24' }}>Analyzing your symptoms</div>
            <div className="text-sm" style={{ color: '#6B6354' }}>This usually takes a few seconds…</div>
          </div>
        )}

        {/* ─── CONVERSATION (Follow-up Questions) ─── */}
        {step === 'conversation' && currentQuestion && (
          <div className="fade-in">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs tracking-widest uppercase" style={{ color: '#8A6D3B' }}>Follow-up Question {questionCount}</div>
              <div className="flex gap-1">
                {[1, 2, 3].map(i => (
                  <div key={i} className="w-6 h-1 rounded-full" style={{ background: i <= questionCount ? '#2D4A3E' : '#D8D1C2' }}></div>
                ))}
              </div>
            </div>

            <div className="p-6 rounded-2xl mb-5" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
              <h2 className="serif text-2xl md:text-3xl leading-tight mb-3" style={{ color: '#1F2A24', fontWeight: 500 }}>
                {currentQuestion.question}
              </h2>
              {currentQuestion.reason && (
                <div className="text-xs italic" style={{ color: '#6B6354' }}>
                  Why: {currentQuestion.reason}
                </div>
              )}
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg text-sm flex items-center gap-2" style={{ background: '#F5D6D6', color: '#7A1F2B' }}>
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <textarea
              rows={3}
              value={currentAnswer}
              onChange={(e) => setCurrentAnswer(e.target.value)}
              placeholder="Type your answer here…"
              className="w-full px-4 py-3 rounded-lg text-base outline-none resize-none mb-4 leading-relaxed"
              style={{ background: '#FFF', border: '1px solid #D8D1C2', color: '#1F2A24' }}
            />

            <button
              onClick={submitAnswer}
              disabled={!currentAnswer.trim() || loading}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full text-base font-medium transition disabled:opacity-40 hover:opacity-90"
              style={{ background: '#1F2A24', color: '#F4F0E8' }}
            >
              {loading ? <><Loader2 size={18} className="animate-spin" /> Thinking…</> : <>Submit Answer <ArrowRight size={18} /></>}
            </button>
          </div>
        )}

        {/* ─── RESULT ─── */}
        {step === 'result' && triageResult && (() => {
          const u = urgencyStyles[triageResult.urgency] || urgencyStyles.routine;
          const UrgencyIcon = u.icon;
          const SpecialistIcon = specialistIcons[triageResult.specialistIcon] || Stethoscope;

          return (
            <div className="fade-in">
              <div className="text-xs tracking-widest uppercase mb-2 no-print" style={{ color: '#8A6D3B' }}>Assessment Complete</div>

              {/* Print-only header (visible in PDF only) */}
              <div className="print-only mb-6 pb-4" style={{ borderBottom: '2px solid #1F2A24' }}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: '#2D4A3E' }}>
                      <Stethoscope size={20} color="#F4F0E8" strokeWidth={2} />
                    </div>
                    <div>
                      <div className="serif text-xl leading-none" style={{ color: '#1F2A24', fontWeight: 600 }}>MedTriage</div>
                      <div className="text-[10px] tracking-widest uppercase mt-1" style={{ color: '#6B6354' }}>Assessment Report</div>
                    </div>
                  </div>
                  <div className="text-xs text-right" style={{ color: '#6B6354' }}>
                    <div>{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                    <div>{new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs mt-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: '#8A6D3B' }}>Age</div>
                    <div style={{ color: '#1F2A24', fontWeight: 500 }}>{patientInfo.age} years</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: '#8A6D3B' }}>Gender</div>
                    <div style={{ color: '#1F2A24', fontWeight: 500 }}>{patientInfo.gender}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: '#8A6D3B' }}>Report ID</div>
                    <div style={{ color: '#1F2A24', fontWeight: 500 }}>MT-{Date.now().toString().slice(-6)}</div>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-[10px] uppercase tracking-wider mb-1" style={{ color: '#8A6D3B' }}>Chief Complaint</div>
                  <div className="text-xs italic leading-relaxed" style={{ color: '#4A4338' }}>"{patientInfo.symptoms}"</div>
                </div>
              </div>

              {/* Urgency Card */}
              <div className="relative p-6 md:p-8 rounded-2xl mb-5 overflow-hidden" style={{ background: u.bg, color: u.text }}>
                <div className="flex items-start gap-4 mb-4">
                  <div className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,255,255,0.15)' }}>
                    <UrgencyIcon size={24} />
                  </div>
                  <div>
                    <div className="text-xs tracking-widest uppercase opacity-70 mb-1">{u.label}</div>
                    <div className="serif text-2xl md:text-3xl leading-tight" style={{ fontWeight: 500 }}>{triageResult.urgencyLabel}</div>
                  </div>
                </div>
                <p className="text-sm md:text-base leading-relaxed opacity-95">{triageResult.summary}</p>
              </div>

              {/* Specialist Card */}
              <div className="p-5 rounded-2xl mb-5 flex items-center gap-4" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                <div className="w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: '#EDE6D5' }}>
                  <SpecialistIcon size={26} color="#2D4A3E" />
                </div>
                <div>
                  <div className="text-xs tracking-widest uppercase mb-1" style={{ color: '#8A6D3B' }}>Recommended Specialist</div>
                  <div className="serif text-2xl" style={{ color: '#1F2A24', fontWeight: 500 }}>{triageResult.specialist}</div>
                </div>
              </div>

              {/* Two-column section */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                {/* Red Flags */}
                <div className="p-5 rounded-2xl" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <AlertTriangle size={16} color="#B85C2A" />
                    <div className="text-xs tracking-widest uppercase" style={{ color: '#B85C2A' }}>Watch out for</div>
                  </div>
                  <ul className="space-y-2">
                    {triageResult.redFlags?.map((f, i) => (
                      <li key={i} className="text-sm leading-relaxed flex gap-2" style={{ color: '#4A4338' }}>
                        <span style={{ color: '#B85C2A' }}>•</span> {f}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Next Steps */}
                <div className="p-5 rounded-2xl" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <CheckCircle2 size={16} color="#3D6B5C" />
                    <div className="text-xs tracking-widest uppercase" style={{ color: '#3D6B5C' }}>What to do now</div>
                  </div>
                  <ul className="space-y-2">
                    {triageResult.nextSteps?.map((s, i) => (
                      <li key={i} className="text-sm leading-relaxed flex gap-2" style={{ color: '#4A4338' }}>
                        <span style={{ color: '#3D6B5C' }}>{i + 1}.</span> {s}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Do's and Don'ts */}
              {(triageResult.dos?.length > 0 || triageResult.donts?.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                  {triageResult.dos?.length > 0 && (
                    <div className="p-5 rounded-2xl" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: '#3D6B5C' }}>
                          <Check size={14} color="#FFF" strokeWidth={3} />
                        </div>
                        <div className="text-xs tracking-widest uppercase" style={{ color: '#3D6B5C' }}>Do this</div>
                      </div>
                      <ul className="space-y-2">
                        {triageResult.dos.map((d, i) => (
                          <li key={i} className="text-sm leading-relaxed flex gap-2" style={{ color: '#4A4338' }}>
                            <Check size={14} className="mt-1 flex-shrink-0" color="#3D6B5C" />
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {triageResult.donts?.length > 0 && (
                    <div className="p-5 rounded-2xl" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: '#7A1F2B' }}>
                          <X size={14} color="#FFF" strokeWidth={3} />
                        </div>
                        <div className="text-xs tracking-widest uppercase" style={{ color: '#7A1F2B' }}>Avoid this</div>
                      </div>
                      <ul className="space-y-2">
                        {triageResult.donts.map((d, i) => (
                          <li key={i} className="text-sm leading-relaxed flex gap-2" style={{ color: '#4A4338' }}>
                            <X size={14} className="mt-1 flex-shrink-0" color="#7A1F2B" />
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Medicines (only for routine / self-care) */}
              {triageResult.medicines?.length > 0 && (
                <div className="p-5 rounded-2xl mb-5" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: '#EDE6D5' }}>
                      <Pill size={16} color="#2D4A3E" />
                    </div>
                    <div>
                      <div className="text-xs tracking-widest uppercase" style={{ color: '#8A6D3B' }}>Common OTC Options</div>
                      <div className="serif text-lg" style={{ color: '#1F2A24', fontWeight: 500 }}>You could consider</div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {triageResult.medicines.map((m, i) => (
                      <div key={i} className="p-3 rounded-lg" style={{ background: '#F4F0E8' }}>
                        <div className="flex items-center justify-between mb-1">
                          <div className="serif text-base" style={{ color: '#1F2A24', fontWeight: 600 }}>{m.name}</div>
                          <div className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: '#EDE6D5', color: '#6B6354' }}>OTC</div>
                        </div>
                        <div className="text-xs mb-1.5" style={{ color: '#4A4338' }}><strong>For:</strong> {m.purpose}</div>
                        <div className="text-xs leading-relaxed flex gap-1.5" style={{ color: '#6B6354' }}>
                          <Info size={12} className="mt-0.5 flex-shrink-0" />
                          <span>{m.note}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 p-3 rounded-lg text-xs leading-relaxed" style={{ background: '#FAE9D4', color: '#5C3A14' }}>
                    <strong>Important:</strong> These are general suggestions only. Ask your pharmacist before taking anything if you're pregnant, breastfeeding, on other medications, or have allergies or chronic conditions.
                  </div>
                </div>
              )}

              {/* Home Remedies */}
              {triageResult.homeRemedies?.length > 0 && (
                <div className="p-5 rounded-2xl mb-5" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: '#E6EFE7' }}>
                      <Leaf size={16} color="#3D6B5C" />
                    </div>
                    <div>
                      <div className="text-xs tracking-widest uppercase" style={{ color: '#8A6D3B' }}>Natural Care</div>
                      <div className="serif text-lg" style={{ color: '#1F2A24', fontWeight: 500 }}>Home remedies that may help</div>
                    </div>
                  </div>
                  <ul className="space-y-2">
                    {triageResult.homeRemedies.map((r, i) => (
                      <li key={i} className="text-sm leading-relaxed flex gap-2" style={{ color: '#4A4338' }}>
                        <Leaf size={14} className="mt-1 flex-shrink-0" color="#3D6B5C" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Exercises */}
              {triageResult.exercises?.length > 0 && (
                <div className="p-5 rounded-2xl mb-5" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: '#EDE6D5' }}>
                      <Dumbbell size={16} color="#2D4A3E" />
                    </div>
                    <div>
                      <div className="text-xs tracking-widest uppercase" style={{ color: '#8A6D3B' }}>Movement</div>
                      <div className="serif text-lg" style={{ color: '#1F2A24', fontWeight: 500 }}>Suggested exercises</div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {triageResult.exercises.map((ex, i) => (
                      <div key={i} className="p-3 rounded-lg flex gap-3" style={{ background: '#F4F0E8' }}>
                        <div className="serif text-xl flex-shrink-0" style={{ color: '#2D4A3E', fontWeight: 600 }}>{i + 1}</div>
                        <div>
                          <div className="serif text-sm mb-1" style={{ color: '#1F2A24', fontWeight: 600 }}>{ex.name}</div>
                          <div className="text-xs leading-relaxed" style={{ color: '#4A4338' }}>{ex.description}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 text-xs italic" style={{ color: '#6B6354' }}>Stop if you feel sharp pain or worsening symptoms.</div>
                </div>
              )}

              {/* Lifestyle & Diet */}
              {triageResult.lifestyle?.length > 0 && (
                <div className="p-5 rounded-2xl mb-5" style={{ background: '#FFF', border: '1px solid #D8D1C2' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: '#EDE6D5' }}>
                      <Lightbulb size={16} color="#8A6D3B" />
                    </div>
                    <div>
                      <div className="text-xs tracking-widest uppercase" style={{ color: '#8A6D3B' }}>Lifestyle &amp; Diet</div>
                      <div className="serif text-lg" style={{ color: '#1F2A24', fontWeight: 500 }}>Small changes that help</div>
                    </div>
                  </div>
                  <ul className="space-y-2">
                    {triageResult.lifestyle.map((tip, i) => (
                      <li key={i} className="text-sm leading-relaxed flex gap-2" style={{ color: '#4A4338' }}>
                        <Apple size={14} className="mt-1 flex-shrink-0" color="#8A6D3B" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Disclaimer */}
              <div className="p-4 rounded-xl flex gap-3 mb-5" style={{ background: '#FAE9D4', border: '1px solid #E8C896' }}>
                <Shield size={18} color="#8A4F1A" className="flex-shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed" style={{ color: '#5C3A14' }}>
                  This is an AI-generated suggestion, not a medical diagnosis. Symptoms can have many causes — please consult a qualified doctor for proper evaluation, especially if symptoms worsen or persist.
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 no-print">
                <button
                  onClick={exportToPDF}
                  className="inline-flex items-center justify-center gap-2 px-6 py-4 rounded-full text-base font-medium transition hover:opacity-90"
                  style={{ background: '#FFF', color: '#1F2A24', border: '1.5px solid #1F2A24' }}
                >
                  <Download size={16} /> Save as PDF
                </button>
                <button
                  onClick={reset}
                  className="inline-flex items-center justify-center gap-2 px-6 py-4 rounded-full text-base font-medium transition hover:opacity-90"
                  style={{ background: '#1F2A24', color: '#F4F0E8' }}
                >
                  <RefreshCw size={16} /> Start New Assessment
                </button>
              </div>
            </div>
          );
        })()}

      </main>

      <footer className="max-w-3xl mx-auto px-5 py-6 text-center no-print">
        <div className="text-[10px] tracking-widest uppercase" style={{ color: '#8A8071' }}>
          © 2026 MedTriage · Not a substitute for professional medical advice
        </div>
      </footer>
    </div>
  );
}