// src/App.js
import React, { useEffect, useState, useRef } from "react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";
import { CloudRain, AlertTriangle, Info, Share2, Send, Leaf } from "lucide-react";

/*
  Full single-file App.js implementing:
  - Collapsible Climate Context (expanded by default)
  - Inputs with action buttons (how to find value)
  - Daily/Monthly normalization + Country dropdown (default India)
  - Local persistence (localStorage)
  - Calculation with improved emission factors
  - Donut pie chart + user/india/global toggles and horizontal comparison
  - Personalized insights (top 3 emitters) with India & Global examples
  - Initiatives (tree pledge, beach cleanup, add idea) stored locally
  - Share via WhatsApp & friend auto-populate via ?data=<base64>
  - All UI uses basic HTML + Tailwind classes (no custom UI lib)
*/

const COLORS = ["#00C49F", "#FFBB28", "#FF8042", "#8884d8", "#82ca9d", "#0088FE"];

const STATIC_FACTS = {
  global: [
    { icon: "🌡️", text: "Global surface temperature has increased ≈ 1.3°C since pre-industrial times." },
    { icon: "💨", text: "Atmospheric CO₂ recently exceeded ~420 ppm — highest in human history." },
    { icon: "🌊", text: "Sea levels have risen about 8–9 inches (since 1880), worsening coastal flood risk." },
    { icon: "⚠️", text: "Extreme weather events (floods, heatwaves) are increasing in frequency and intensity." },
  ],
  India: [
    { icon: "🌧️", text: "India has seen a significant rise in extreme rainfall events and local cloudbursts." },
    { icon: "🔥", text: "Heatwaves are becoming more frequent, impacting health and agriculture." },
    { icon: "🌾", text: "Climate variability threatens agricultural yields in vulnerable regions." },
  ],
  "United States": [
    { icon: "🔥", text: "Wildfires and extreme heat have increased in many western regions." },
    { icon: "🌪️", text: "Stronger storms and flooding events have been recorded." },
  ],
  // add more countries as needed
};

export default function App() {
  // --- UI / page state
  const [activeTab, setActiveTab] = useState("Results"); // Results | Insights | Initiatives
  const [contextOpen, setContextOpen] = useState(true); // collapsible, expanded by default

  // --- Inputs
  const [country, setCountry] = useState("India");
  const [frequency, setFrequency] = useState("Monthly"); // Daily | Monthly
  const [inputs, setInputs] = useState({
    electricity: "", // kWh per frequency
    travel: "", // km per frequency
    phoneUsage: "", // hours per frequency
    aiUsage: "", // hours per frequency
    videoStreaming: "", // hours per frequency
    water: "", // litres per frequency
    trees: "", // number of trees planted/supported per year
  });

  // --- Results & friend comparison
  const [results, setResults] = useState(null);
  const [friendResults, setFriendResults] = useState(null);

  // --- Initiatives / user ideas
  const [pledgeTrees, setPledgeTrees] = useState("");
  const [cleanupDate, setCleanupDate] = useState("");
  const [userIdea, setUserIdea] = useState("");
  const [userIdeas, setUserIdeas] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("userIdeas") || "[]");
    } catch {
      return [];
    }
  });

  // --- chart view (user | india | global)
  const [chartView, setChartView] = useState("user");

  // for focusing input fields (avoid losing focus)
  const inputRefs = useRef({});

  // --- emission parameters (tuned to avoid inflated outputs)
  const EMISSION = {
    gridFactor: 0.60, // kg CO2 per kWh (approx)
    travelEF: 0.17, // kg CO2 per km (average car)
    energyPerGB: 0.06, // kWh per GB transfer
    phonePower: 0.005, // kW average phone active draw
    laptopPower: 0.02, // kW average laptop for AI front-end
    aiServerKWhPerHr: 0.25, // rough server compute overhead per AI-hour
    waterEF: 0.0003, // kg CO2 per litre
    offsetPerTree: 21, // kg CO2 per tree per year
  };

  // Benchmarks (tons/year for whole-person footprint approximations)
  const INDIA_AVG_TONS = 2.0; // user asked to keep India average = 2 tons/year
  const GLOBAL_AVG_TONS = 4.5; // global average = 4.5 tons/year

  // --- helper: normalize to yearly based on frequency
  function normalizeToYear(value, freq) {
    const v = parseFloat(value || 0);
    if (!v) return 0;
    if (freq === "Daily") return v * 365;
    if (freq === "Monthly") return v * 12;
    return v; // assume yearly if already entered as yearly
  }

  // --- restore saved inputs/results + parse friend data from URL
  useEffect(() => {
    // restore inputs
    try {
      const savedInputs = JSON.parse(localStorage.getItem("carbonInputs") || "null");
      const savedFreq = localStorage.getItem("carbonFrequency") || null;
      const savedResults = JSON.parse(localStorage.getItem("carbonResults") || "null");
      const savedCountry = localStorage.getItem("carbonCountry") || null;
      if (savedInputs) setInputs(savedInputs);
      if (savedFreq) setFrequency(savedFreq);
      if (savedResults) setResults(savedResults);
      if (savedCountry) setCountry(savedCountry);
    } catch (e) {
      console.warn("restore error", e);
    }

    // parse ?data=<base64> for friend results
    try {
      const params = new URLSearchParams(window.location.search);
      const data = params.get("data");
      if (data) {
        const decoded = JSON.parse(atob(data));
        setFriendResults(decoded);
        // show results tab
        setActiveTab("Results");
      }
    } catch (e) {
      // ignore invalid
    }
  }, []);

  // persist user ideas
  useEffect(() => {
    localStorage.setItem("userIdeas", JSON.stringify(userIdeas));
  }, [userIdeas]);

  // persist inputs & country when they change (but keep results until user calculates again)
  useEffect(() => {
    try {
      localStorage.setItem("carbonInputs", JSON.stringify(inputs));
      localStorage.setItem("carbonFrequency", frequency);
      localStorage.setItem("carbonCountry", country);
    } catch (e) {
      console.warn("persist inputs failed", e);
    }
  }, [inputs, frequency, country]);

  // --- calculation
  function handleCalculate() {
    // normalize
    const yearlyTravelKm = normalizeToYear(inputs.travel, frequency);
    const yearlyElecKWh = normalizeToYear(inputs.electricity, frequency);
    const yearlyPhoneHrs = normalizeToYear(inputs.phoneUsage, frequency);
    const yearlyAiHrs = normalizeToYear(inputs.aiUsage, frequency);
    const yearlyStreamingHrs = normalizeToYear(inputs.videoStreaming, frequency);
    const yearlyWaterLitres = normalizeToYear(inputs.water, frequency);

    // travel kg
    const travelKg = yearlyTravelKm * EMISSION.travelEF;

    // electricity kg
    const electricityKg = yearlyElecKWh * EMISSION.gridFactor;

    // phone energy + data
    const phoneGB = yearlyPhoneHrs * 0.2; // GB/hour phone
    const phoneKWh = yearlyPhoneHrs * EMISSION.phonePower + phoneGB * EMISSION.energyPerGB;
    const phoneKg = phoneKWh * EMISSION.gridFactor;

    // ai: device + data + server overhead
    const aiGB = yearlyAiHrs * 0.4; // GB/hour for AI
    const aiKWh = yearlyAiHrs * EMISSION.laptopPower + aiGB * EMISSION.energyPerGB + yearlyAiHrs * EMISSION.aiServerKWhPerHr;
    const aiKg = aiKWh * EMISSION.gridFactor;

    // streaming
    const streamGB = yearlyStreamingHrs * 2.0; // GB/hour
    const streamKWh = yearlyStreamingHrs * EMISSION.phonePower + streamGB * EMISSION.energyPerGB;
    const streamKg = streamKWh * EMISSION.gridFactor;

    const internetKg = phoneKg + aiKg + streamKg;

    // water
    const waterKg = yearlyWaterLitres * EMISSION.waterEF;

    // total kg
    const totalKg = travelKg + electricityKg + internetKg + waterKg;

    const enteredTrees = parseFloat(inputs.trees || 0);
    const treeOffsetKg = (enteredTrees || 0) * EMISSION.offsetPerTree;
    const netKg = totalKg - treeOffsetKg;

    // trees required to offset full footprint
    const treesRequired = Math.ceil(Math.max(totalKg - treeOffsetKg, 0) / EMISSION.offsetPerTree);

    // impact metrics
    const forestM2 = Math.max(netKg, 0) * 0.045; // m² per kg
    const tempPerTon = 0.00000000045; // °C per ton per person (tiny)
    const tempPerMillion = ((netKg / 1000) * tempPerTon) * 1e6;

    const computed = {
      yearlyTravelKg: travelKg,
      yearlyElectricityKg: electricityKg,
      yearlyInternetKg: internetKg,
      yearlyWaterKg: waterKg,
      totalKg,
      treeOffsetKg,
      netKg,
      treesRequired,
      forestM2,
      tempPerMillion,
      // converted to tons/year for UI
      yearlyTravelTons: travelKg / 1000,
      yearlyElectricityTons: electricityKg / 1000,
      yearlyInternetTons: internetKg / 1000,
      yearlyWaterTons: waterKg / 1000,
      totalTons: totalKg / 1000,
      netTons: netKg / 1000,
      treeOffsetTons: treeOffsetKg / 1000,
      normalizedInputs: {
        frequency,
        yearlyTravelKm,
        yearlyElecKWh,
        yearlyPhoneHrs,
        yearlyAiHrs,
        yearlyStreamingHrs,
        yearlyWaterLitres,
        enteredTrees,
      },
    };

    setResults(computed);
    localStorage.setItem("carbonResults", JSON.stringify(computed));
    setActiveTab("Results");
  }

  // --- share link generation (base64 results in ?data=)
  function generateShareLink() {
    if (!results) {
      alert("Please calculate first to generate a share link.");
      return null;
    }
    const encoded = btoa(JSON.stringify(results));
    return `${window.location.origin}${window.location.pathname}?data=${encoded}`;
  }

  async function shareWhatsApp() {
    const link = generateShareLink();
    if (!link) return;
    const text = `🌿 My carbon footprint results: ${results ? `${results.netTons.toFixed(2)} tons CO2/year` : ""}\nCompare here: ${link}`;
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
  }

  // --- insights: top 3 categories and suggestions
  function getTopSources(res) {
    if (!res) return [];
    const sources = [
      { key: "Electricity", value: res.yearlyElectricityTons },
      { key: "Travel", value: res.yearlyTravelTons },
      { key: "Internet & Devices", value: res.yearlyInternetTons },
      { key: "Water", value: res.yearlyWaterTons },
    ];
    return sources.sort((a, b) => b.value - a.value).slice(0, 3);
  }

  function suggestionFor(key) {
    const map = {
      Electricity: {
        india: "Switch to LED lighting, service AC, consider rooftop solar (available as subsidies in many states).",
        global: "Switch to 100% renewable energy plans; install efficient heat pumps and rooftop solar.",
      },
      Travel: {
        india: "Use public transport, shared rides or cycle for short commutes; plan one weekly car-free day.",
        global: "Choose rail over short-haul flights, use EV/hybrid cars or offset flights with verified projects.",
      },
      "Internet & Devices": {
        india: "Lower video quality, use Wi-Fi (not mobile data) for streaming, charge devices with green energy where possible.",
        global: "Use energy-efficient devices, prefer local caching, and consolidate heavy compute tasks.",
      },
      Water: {
        india: "Fix leaks, install low-flow fixtures, harvest rainwater for non-potable uses.",
        global: "Reuse greywater, adopt water-saving appliances and drought-resistant landscaping.",
      },
    };
    return map[key] || { india: "Reduce usage & choose efficient alternatives.", global: "Adopt efficient technologies and behavior." };
  }

  // --- Initiatives handlers
  function handlePledge() {
    const n = parseInt(pledgeTrees || "0", 10);
    if (n > 0) {
      alert(`Thanks! You pledged ${n} trees. (Stored locally for now.)`);
      setUserIdeas((prev) => [`Pledged ${n} trees`, ...prev]);
      setPledgeTrees("");
    } else {
      alert("Enter a number of trees to pledge.");
    }
  }

  function handleJoinCleanup() {
    if (!cleanupDate) return alert("Choose a date for the beach clean-up.");
    alert(`Thanks! You signed up for the beach clean-up on ${cleanupDate}. (Stored locally.)`);
    setUserIdeas((prev) => [`Joined beach clean-up on ${cleanupDate}`, ...prev]);
    setCleanupDate("");
  }

  function handleAddIdea() {
    if (!userIdea.trim()) return alert("Write an idea first.");
    setUserIdeas((prev) => [userIdea.trim(), ...prev]);
    setUserIdea("");
  }

  // --- reset saved data
  function resetAll() {
    if (!window.confirm("Clear saved inputs, results and ideas?")) return;
    localStorage.removeItem("carbonInputs");
    localStorage.removeItem("carbonFrequency");
    localStorage.removeItem("carbonCountry");
    localStorage.removeItem("carbonResults");
    localStorage.removeItem("userIdeas");
    setInputs({ electricity: "", travel: "", phoneUsage: "", aiUsage: "", videoStreaming: "", water: "", trees: "" });
    setResults(null);
    setUserIdeas([]);
    setFriendResults(null);
    setActiveTab("Results");
  }

  // --- Chart data helpers (for the donut & comparison bars)
  function chartDataFromResults(res) {
    if (!res) return [
      { name: "Electricity", value: 0.01 },
      { name: "Travel", value: 0.01 },
      { name: "Internet & Devices", value: 0.01 },
      { name: "Water", value: 0.01 },
    ];
    return [
      { name: "Electricity", value: res.yearlyElectricityTons },
      { name: "Travel", value: res.yearlyTravelTons },
      { name: "Internet & Devices", value: res.yearlyInternetTons },
      { name: "Water", value: res.yearlyWaterTons },
    ];
  }

  // Colors logic: if user > India change color to red-ish; if > global change to darker red
  function colorForComparison(userVal, indiaVal, globalVal) {
    if (userVal > globalVal) return "#e11d48"; // red
    if (userVal > indiaVal) return "#f97316"; // orange
    return "#10b981"; // green
  }

  // --- UI render
  const userChartData = chartDataFromResults(results);
  const indiaChartData = [
    { name: "Electricity", value: (INDIA_AVG_TONS * 1000 * 0.6) / 1000 }, // rough split - keep proportionate
    { name: "Travel", value: (INDIA_AVG_TONS * 1000 * 0.4) / 1000 },
    { name: "Internet & Devices", value: 0.2 },
    { name: "Water", value: 0.1 },
  ];
  const globalChartData = [
    { name: "Electricity", value: (GLOBAL_AVG_TONS * 1000 * 0.6) / 1000 },
    { name: "Travel", value: (GLOBAL_AVG_TONS * 1000 * 0.4) / 1000 },
    { name: "Internet & Devices", value: 0.4 },
    { name: "Water", value: 0.2 },
  ];

  const activeChartData = chartView === "user" ? userChartData : chartView === "india" ? indiaChartData : globalChartData;
  const totalActiveTons = activeChartData.reduce((s, x) => s + (x.value > 0 ? x.value : 0), 0);
  const userTotalTons = results ? results.netTons : 0;

  // fetch country-specific static facts
  const countryFacts = STATIC_FACTS[country] || STATIC_FACTS["India"];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 p-6">
      <header className="max-w-5xl mx-auto mb-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-bold">🌍 Carbon Footprint Tracker</h1>
          <div className="flex gap-2 items-center">
            <button className="bg-white border px-3 py-1 rounded-md text-sm" onClick={() => setContextOpen((p) => !p)}>
              {contextOpen ? "Hide Context" : "Show Context"}
            </button>
            <button className="bg-slate-900 text-white px-3 py-1 rounded-md text-sm" onClick={resetAll}>Reset All</button>
          </div>
        </div>
        <p className="text-sm text-slate-600 mt-2">Track, compare and reduce your carbon footprint — results persist locally.</p>
      </header>

      <main className="max-w-5xl mx-auto space-y-6">
        {/* Context card (collapsible, expanded by default) */}
        <section className={`bg-gradient-to-r from-blue-50 to-green-50 rounded-2xl p-4 shadow ${contextOpen ? "" : "hidden"}`}>
          <div className="flex items-start gap-4">
            <div className="p-3 bg-white rounded-lg shadow-sm">
              <CloudRain className="text-blue-500 w-10 h-10" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Climate Reality Check</h2>
              <p className="text-sm text-slate-700 mt-1">
                Global climate indicators show rapid changes — the following facts explain why reducing emissions matters today.
              </p>

              <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <h4 className="font-semibold text-sm">Global</h4>
                  <ul className="text-sm text-slate-700 list-disc ml-5 mt-1 space-y-1">
                    {STATIC_FACTS.global.map((f, i) => <li key={i}>{f.icon} {f.text}</li>)}
                  </ul>
                </div>

                <div>
                  <h4 className="font-semibold text-sm">About {country}</h4>
                  <ul className="text-sm text-slate-700 list-disc ml-5 mt-1 space-y-1">
                    {countryFacts.map((f, i) => <li key={i}>{f.icon} {f.text}</li>)}
                  </ul>
                </div>
              </div>

              <div className="mt-4">
                <button className="bg-green-600 text-white px-4 py-2 rounded-md" onClick={() => {
                  // scroll to input area
                  const el = document.getElementById("input-area");
                  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                }}>
                  Let's take action
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Input area */}
        <section id="input-area" className="bg-white rounded-2xl p-6 shadow">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium">Country</label>
              <select className="border p-2 rounded-md" value={country} onChange={(e) => setCountry(e.target.value)}>
                <option>India</option>
                <option>United States</option>
                <option>United Kingdom</option>
                <option>Germany</option>
                <option>Australia</option>
                <option>Japan</option>
              </select>
            </div>

            <div className="flex items-center gap-3">
              <label className="text-sm font-medium">Measure</label>
              <div className="flex gap-2">
                <button onClick={() => setFrequency("Daily")} className={`px-3 py-1 rounded-md ${frequency === "Daily" ? "bg-slate-900 text-white" : "bg-white border"}`}>Daily</button>
                <button onClick={() => setFrequency("Monthly")} className={`px-3 py-1 rounded-md ${frequency === "Monthly" ? "bg-slate-900 text-white" : "bg-white border"}`}>Monthly</button>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Input rows */}
            {[
              { id: "electricity", label: "Electricity (kWh)" , hint: "Check 'Total kWh' on your electricity bill. If daily, multiply by 30 for month."},
              { id: "travel", label: "Travel (km)", hint: "Use trip meter or Google Maps to estimate weekly/monthly km driven." },
              { id: "phoneUsage", label: "Phone usage (hrs)", hint: "Use Screen Time / Digital Wellbeing for average hours per day." },
              { id: "aiUsage", label: "AI usage (hrs)", hint: "Estimate hours using AI tools (ChatGPT, image AI etc.)." },
              { id: "videoStreaming", label: "Video streaming (hrs)", hint: "Check streaming app usage or estimate hours." },
              { id: "water", label: "Water (litres)", hint: "Check water bill; typical daily use ~100-200 L per person." },
              { id: "trees", label: "Trees planted / supported (count)", hint: "Enter number of trees you planted or sponsor per year." },
            ].map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <label className="text-sm font-medium">{f.label}</label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={(el) => inputRefs.current[f.id] = el}
                    className="border rounded-md p-2 w-28 text-right"
                    type="number"
                    min="0"
                    step="any"
                    value={inputs[f.id] ?? ""}
                    onChange={(e) => setInputs((p) => ({ ...p, [f.id]: e.target.value }))}
                    onFocus={() => { /* keep focus behavior normal */ }}
                  />
                  <button title="How to find this value" className="bg-blue-50 text-blue-700 px-2 py-1 rounded-md text-xs flex items-center gap-1"
                    onClick={() => alert(f.hint)}>
                    <Info size={14} /> How
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 flex gap-3">
            <button className="bg-green-600 text-white px-4 py-2 rounded-md" onClick={handleCalculate}>Calculate</button>
            <button className="bg-blue-600 text-white px-4 py-2 rounded-md flex items-center gap-2" onClick={shareWhatsApp}><Share2 size={14} /> Share (WhatsApp)</button>
            <button className="bg-gray-100 px-4 py-2 rounded-md" onClick={() => {
              // quick load example dataset for testing/demo (not overwriting saved)
              setInputs({ electricity: "300", travel: "6000", phoneUsage: "2", aiUsage: "20", videoStreaming: "50", water: "5000", trees: "2" });
              alert("Demo values loaded into inputs. Click Calculate to see results.");
            }}>Load demo</button>
          </div>

          <p className="mt-3 text-xs text-slate-500">Values persist locally. Change them any time and re-calculate. Share results with friends — they will auto-populate the comparison when they open the link.</p>
        </section>

        {/* Tabs for Results / Insights / Initiatives */}
        <section className="bg-white rounded-2xl p-4 shadow">
          <div className="flex gap-3 border-b pb-3">
            {["Results", "Insights", "Initiatives"].map((t) => (
              <button key={t} onClick={() => setActiveTab(t)} className={`px-4 py-2 rounded-md ${activeTab === t ? "bg-slate-900 text-white" : "bg-white text-slate-700"}`}>{t}</button>
            ))}
          </div>

          <div className="mt-4">
            {activeTab === "Results" && (
              <div>
                {/* Top summary */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold">Results summary</h3>
                    {results ? (
                      <p className="text-sm text-slate-700">
                        Net footprint: <span className="font-semibold">{results.netTons.toFixed(2)} tons CO₂/year</span>
                        {" "} (after offsets). Total before offsets: {results.totalTons.toFixed(2)} tons/yr.
                      </p>
                    ) : (
                      <p className="text-sm text-slate-700">No results yet — enter inputs and press Calculate.</p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button onClick={() => { setChartView("user"); }} className={`px-3 py-1 rounded-md ${chartView === "user" ? "bg-slate-900 text-white" : "bg-white border"}`}>You</button>
                    <button onClick={() => { setChartView("india"); }} className={`px-3 py-1 rounded-md ${chartView === "india" ? "bg-slate-900 text-white" : "bg-white border"}`}>India</button>
                    <button onClick={() => { setChartView("global"); }} className={`px-3 py-1 rounded-md ${chartView === "global" ? "bg-slate-900 text-white" : "bg-white border"}`}>Global</button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  {/* Pie chart */}
                  <div className="bg-white rounded-lg p-3">
                    <h4 className="text-sm font-medium mb-2">Category breakdown</h4>
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={activeChartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={3}
                          label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        >
                          {activeChartData.map((entry, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={(v) => `${v.toFixed(2)} tons`} />
                        <Legend verticalAlign="bottom" height={36} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Comparison & metrics */}
                  <div className="bg-white rounded-lg p-3">
                    <h4 className="text-sm font-medium mb-2">Comparison</h4>
                    <div className="mb-4">
                      <BarChart width={420} height={160} data={[
                        { name: "India avg", value: INDIA_AVG_TONS },
                        { name: "You", value: results ? Math.max(results.netTons, 0) : 0 },
                        { name: "Global avg", value: GLOBAL_AVG_TONS },
                      ]}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="value" fill="#8884d8" />
                      </BarChart>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm">India avg: <strong>{INDIA_AVG_TONS} tons/yr</strong> — Global avg: <strong>{GLOBAL_AVG_TONS} tons/yr</strong></p>

                      <div className="text-sm">
                        <p>Equivalent impacts (approx):</p>
                        <ul className="list-disc ml-5 text-slate-700">
                          <li>{results ? Math.round(results.netTons * 5) : 0} trees planted (needed to offset per year)</li>
                          <li>{results ? results.forestM2.toFixed(1) : "0.0"} m² forest effect (approx)</li>
                          <li>{results ? results.tempPerMillion.toFixed(6) : "0.000000"} °C per million people (illustrative)</li>
                        </ul>
                      </div>

                      <div className="mt-3">
                        <button className="bg-green-600 text-white px-3 py-1 rounded-md mr-2" onClick={() => {
                          const link = generateShareLink();
                          if (link) {
                            navigator.clipboard?.writeText(link);
                            alert("Share link copied. Paste in WhatsApp or send directly.");
                          }
                        }}>Copy Share Link</button>

                        <button className="bg-blue-600 text-white px-3 py-1 rounded-md" onClick={shareWhatsApp}><Share2 size={12} /> Share via WhatsApp</button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Friend comparison */}
                {friendResults && (
                  <div className="mt-6 bg-slate-50 p-3 rounded-lg">
                    <h4 className="font-semibold">Friend's results (from shared link)</h4>
                    <p className="text-sm">Friend's net total: <strong>{friendResults.netTons.toFixed(2)} tons/year</strong></p>
                    <div className="mt-2 h-36">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={[
                          { name: "You", value: results ? results.netTons : 0 },
                          { name: "Friend", value: friendResults.netTons },
                        ]}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="value" fill="#10b981" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "Insights" && (
              <div>
                <h3 className="text-lg font-semibold">Insights — Personalized</h3>
                {!results && <p className="text-sm text-slate-700 mt-2">Calculate results first to get personalized insights.</p>}
                {results && (
                  <div className="mt-4 space-y-4">
                    {getTopSources(results).map((s, idx) => {
                      const key = s.key;
                      const sug = suggestionFor(key);
                      return (
                        <div key={idx} className="bg-white rounded-lg p-4 shadow-sm">
                          <div className="flex justify-between items-start">
                            <div>
                              <h4 className="font-semibold">{key}</h4>
                              <p className="text-sm text-slate-600">Your contribution: <strong>{s.value.toFixed(2)} tons/yr</strong></p>
                            </div>
                            <div className="text-sm text-slate-500">Rank #{idx + 1}</div>
                          </div>

                          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <h5 className="text-sm font-semibold">India — immediate actions</h5>
                              <p className="text-sm text-slate-700 mt-1">{sug.india}</p>
                            </div>
                            <div>
                              <h5 className="text-sm font-semibold">Global — progressive examples</h5>
                              <p className="text-sm text-slate-700 mt-1">{sug.global}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div className="p-3 text-sm text-slate-600 bg-amber-50 rounded">
                      Tip: Focus on your top contributor first — small changes there produce the largest reduction.
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "Initiatives" && (
              <div>
                <h3 className="text-lg font-semibold">Initiatives & Pledges</h3>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white rounded-lg p-4">
                    <h4 className="font-semibold">🌳 Tree Plantation Drive</h4>
                    <p className="text-sm text-slate-700 mt-1">Pledge how many trees you commit to planting/supporting this year.</p>
                    <div className="mt-3 flex gap-2">
                      <input type="number" min="0" value={pledgeTrees} onChange={(e) => setPledgeTrees(e.target.value)} className="border p-2 rounded w-32" placeholder="e.g., 5" />
                      <button onClick={handlePledge} className="bg-green-600 text-white px-3 py-1 rounded-md">Pledge</button>
                    </div>
                  </div>

                  <div className="bg-white rounded-lg p-4">
                    <h4 className="font-semibold">🏖️ Beach Cleaning Drive</h4>
                    <p className="text-sm text-slate-700 mt-1">Sign up for a local beach cleaning (pick a date).</p>
                    <div className="mt-3 flex gap-2">
                      <input type="date" value={cleanupDate} onChange={(e) => setCleanupDate(e.target.value)} className="border p-2 rounded" />
                      <button onClick={handleJoinCleanup} className="bg-blue-600 text-white px-3 py-1 rounded-md">Join</button>
                    </div>
                  </div>

                  <div className="bg-white rounded-lg p-4 md:col-span-2">
                    <h4 className="font-semibold">💡 Share your idea</h4>
                    <p className="text-sm text-slate-700 mt-1">Add a suggestion for the community (stored on your device).</p>
                    <div className="mt-3 flex gap-2">
                      <input type="text" className="border p-2 rounded flex-1" placeholder="Suggest an initiative..." value={userIdea} onChange={(e) => setUserIdea(e.target.value)} />
                      <button onClick={handleAddIdea} className="bg-indigo-600 text-white px-3 py-1 rounded-md">Add</button>
                    </div>

                    {userIdeas.length > 0 && (
                      <div className="mt-3">
                        <h5 className="font-semibold text-sm">Your saved ideas</h5>
                        <ul className="list-disc ml-5 text-sm text-slate-700 mt-2 space-y-1">
                          {userIdeas.map((u, i) => <li key={i}>{u}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-500 mt-3">Note: To share ideas live across users you'd need a backend — currently ideas are stored on your device for privacy.</p>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="max-w-5xl mx-auto text-sm text-slate-500 mt-6">
        <p>Data and equivalences are approximate and illustrative. For detailed audits use verified carbon calculators and lifecycle analyses.</p>
      </footer>
    </div>
  );
}
