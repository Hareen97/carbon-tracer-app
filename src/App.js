import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "./components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
} from "recharts";

/*
  Single-file Carbon Footprint Tracker
  - Local persistence (localStorage)
  - Shareable encoded link for friend comparison (?data=<base64>)
  - Input help toggles
  - Consolidated phone usage, AI separate
  - Improved emission formulas, impact metrics (forest m², temp per million)
  - User-submitted ideas (stored locally)
  - Inline comments explain each part
*/

export default function App() {
  // App navigation
  const [active, setActive] = useState("Setup"); // Setup | Input | Results | Insights | Initiatives
  const [frequency, setFrequency] = useState(null); // Daily | Weekly | Monthly

  // Inputs
  const [inputs, setInputs] = useState({
    travel: "",
    electricity: "",
    phoneUsage: "",
    aiUsage: "",
    videoStreaming: "",
    water: "",
    trees: "",
  });

  // Results for the user and friend (if link provided)
  const [results, setResults] = useState(null);
  const [friendResults, setFriendResults] = useState(null);

  // Info tip toggles per input
  const [infoOpen, setInfoOpen] = useState({});

  // User ideas for neutralization
  const [userIdea, setUserIdea] = useState("");
  const [userIdeas, setUserIdeas] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("userIdeas") || "[]");
    } catch {
      return [];
    }
  });

  // Info tips content (practical guidance)
  const infoTips = {
    travel: "Estimate km driven or travelled: check vehicle trip meter or use Google Maps route distances.",
    electricity: "Look at 'Total kWh consumed' on your monthly electricity bill. Use the same frequency you selected.",
    phoneUsage: "Check your phone's Screen Time / Digital Wellbeing for average daily hours of phone use.",
    aiUsage: "Estimate hours using AI tools (ChatGPT, image generators).",
    videoStreaming: "Check streaming app usage or estimate hours per frequency.",
    water: "Check your water bill or estimate per-person daily usage (~100-200 L/day).",
    trees: "Count trees you've planted or support (for offsets).",
  };

  // Emission assumptions (tuned to avoid inflated values)
  const EMISSION = {
    gridFactorIndia: 0.60, // kg CO2 per kWh (approx)
    travelEF: 0.17, // kg CO2 per km (average car)
    energyPerGB: 0.06, // kWh per GB (network + data center transfer)
    phonePower: 0.005, // kW (5 W average phone active use)
    laptopPower: 0.02, // kW (20 W for light compute)
    waterEF: 0.0003, // kg CO2 per litre (embedded)
    offsetPerTree: 21, // kg CO2 captured per tree per year
  };

  const BITRATES = {
    phone: 0.2, // GB/hour (mixed phone usage)
    ai: 0.4, // GB/hour (AI interactions)
    streaming: 2.0, // GB/hour streaming
  };

  const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042"];

  // Utility: normalize to yearly based on frequency
  function normalizeToYear(value, freq) {
    const v = parseFloat(value || 0);
    if (!v) return 0;
    if (freq === "Daily") return v * 365;
    if (freq === "Weekly") return v * 52;
    if (freq === "Monthly") return v * 12;
    return v;
  }

  // On load: restore saved user inputs/results and check for shared friend data in URL
  useEffect(() => {
    try {
      const savedInputs = JSON.parse(localStorage.getItem("carbonInputs") || "null");
      const savedFreq = localStorage.getItem("frequency") || null;
      const savedResults = JSON.parse(localStorage.getItem("results") || "null");
      if (savedInputs && savedFreq) {
        setInputs(savedInputs);
        setFrequency(savedFreq);
        if (savedResults) setResults(savedResults);
      }
    } catch (e) {
      console.warn("restore failed", e);
    }

    // parse ?data=<base64> for friend results
    try {
      const params = new URLSearchParams(window.location.search);
      const data = params.get("data");
      if (data) {
        const decoded = JSON.parse(atob(data));
        setFriendResults(decoded);
        setActive("Results");
      }
    } catch (e) {
      // ignore if invalid
    }
  }, []);

  // Persist inputs and results after calculation
  useEffect(() => {
    try {
      if (results) {
        localStorage.setItem("carbonInputs", JSON.stringify(inputs));
        if (frequency) localStorage.setItem("frequency", frequency);
        localStorage.setItem("results", JSON.stringify(results));
      }
    } catch (e) {
      console.warn("persist failed", e);
    }
  }, [results]);

  // Persist user ideas
  useEffect(() => {
    localStorage.setItem("userIdeas", JSON.stringify(userIdeas));
  }, [userIdeas]);

  // Calculation: uses normalized yearly inputs and EMISSION assumptions
  function handleCalculate() {
    if (!frequency) {
      alert("Please choose a frequency (Daily/Weekly/Monthly) before calculating.");
      return;
    }

    const {
      gridFactorIndia,
      travelEF,
      energyPerGB,
      phonePower,
      laptopPower,
      waterEF,
      offsetPerTree,
    } = EMISSION;

    // normalized yearly values:
    const yearlyTravelKm = normalizeToYear(inputs.travel, frequency);
    const yearlyElecKWh = normalizeToYear(inputs.electricity, frequency);
    const yearlyPhoneHrs = normalizeToYear(inputs.phoneUsage, frequency);
    const yearlyAiHrs = normalizeToYear(inputs.aiUsage, frequency);
    const yearlyStreamingHrs = normalizeToYear(inputs.videoStreaming, frequency);
    const yearlyWater = normalizeToYear(inputs.water, frequency);

    // Travel emissions:
    const travelKg = yearlyTravelKm * travelEF;

    // Electricity emissions:
    const elecKg = yearlyElecKWh * gridFactorIndia;

    // Phone internet/device:
    const phoneGB = yearlyPhoneHrs * BITRATES.phone;
    const phoneEnergyKWh = yearlyPhoneHrs * phonePower + phoneGB * energyPerGB; // device + network
    const phoneKg = phoneEnergyKWh * gridFactorIndia;

    // AI usage: assume heavier server-side compute + laptop use
    const aiGB = yearlyAiHrs * BITRATES.ai;
    const aiServerOverheadKWh = yearlyAiHrs * 0.25; // rough server compute per hour
    const aiEnergyKWh = yearlyAiHrs * laptopPower + aiGB * energyPerGB + aiServerOverheadKWh;
    const aiKg = aiEnergyKWh * gridFactorIndia;

    // Streaming:
    const streamGB = yearlyStreamingHrs * BITRATES.streaming;
    const streamEnergyKWh = yearlyStreamingHrs * phonePower + streamGB * energyPerGB;
    const streamKg = streamEnergyKWh * gridFactorIndia;

    // Combined internet/devices emissions:
    const internetKg = phoneKg + aiKg + streamKg;

    // Water:
    const waterKg = yearlyWater * waterEF;

    // Total & offsets:
    const totalKg = travelKg + elecKg + internetKg + waterKg;
    const enteredTrees = parseFloat(inputs.trees || 0);
    const treeOffsetKg = enteredTrees * offsetPerTree;
    const netKg = totalKg - treeOffsetKg;

    const treesRequired = Math.ceil(Math.max(totalKg - treeOffsetKg, 0) / offsetPerTree);

    // Benchmarks (approx)
    const indiaParams = { travel: 800, electricity: 1200, internet: 200, water: 50 };
    const worldParams = { travel: 1500, electricity: 1800, internet: 400, water: 100 };

    // Impact metrics (forest & temp)
    // forest area: 1 kg CO2 ≈ 0.045 m² forest lost (approx)
    const forestPerKgM2 = 0.045;
    const forestM2 = Math.max(netKg, 0) * forestPerKgM2;

    // temperature: tiny per person; show per million for readability
    const tempPerTon = 0.00000000045; // °C per ton per person (approx)
    const tempPerMillion = (netKg / 1000) * tempPerTon * 1e6; // °C per million people

    const computed = {
      yearlyTravel: travelKg,
      yearlyElectricity: elecKg,
      yearlyInternet: internetKg,
      yearlyWater: waterKg,
      total: totalKg,
      treeOffset: treeOffsetKg,
      netTotal: netKg,
      treesRequired,
      indiaParams,
      worldParams,
      forestM2,
      tempPerMillion,
      normalizedInputs: {
        frequency,
        yearlyTravelKm,
        yearlyElecKWh,
        yearlyPhoneHrs,
        yearlyAiHrs,
        yearlyStreamingHrs,
        yearlyWater,
        enteredTrees,
      },
    };

    setResults(computed);
    setActive("Results");
  }

  // Sharing: encode results as base64 in URL param ?data=<base64>
  function generateShareLink() {
    if (!results) return null;
    const encoded = btoa(JSON.stringify(results));
    return `${window.location.origin}${window.location.pathname}?data=${encoded}`;
  }

  async function copyShareLink() {
    const link = generateShareLink();
    if (!link) {
      alert("Calculate your results first to generate a share link.");
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      alert("Share link copied to clipboard!");
    } catch {
      prompt("Copy this link:", link);
    }
  }

  // Edit inputs from results view
  function editInputs() {
    setActive("Input");
  }

  // Add user idea
  function addUserIdea() {
    if (!userIdea.trim()) return;
    setUserIdeas((s) => [userIdea.trim(), ...s]);
    setUserIdea("");
  }

  // Reset all saved data
  function resetAll() {
// eslint-disable-next-line no-restricted-globals
    if (!confirm("Clear saved inputs and results?")) return;
    localStorage.removeItem("carbonInputs");
    localStorage.removeItem("frequency");
    localStorage.removeItem("results");
    setInputs({
      travel: "",
      electricity: "",
      phoneUsage: "",
      aiUsage: "",
      videoStreaming: "",
      water: "",
      trees: "",
    });
    setFrequency(null);
    setResults(null);
    setFriendResults(null);
    setActive("Setup");
  }

  // Simple reusable input row (Label + Input + info)
  function FormInput({ label, id, value, setInputs, info }) {
    return (
      <div className="mb-3">
        <div className="flex items-center justify-between">
          <Label htmlFor={id}>{label}</Label>
          <button
            onClick={() => setInfoOpen((p) => ({ ...p, [id]: !p[id] }))}
            className="text-slate-500 text-sm hover:text-slate-800"
            title="How to find this value"
          >
            ℹ️
          </button>
        </div>
        {infoOpen[id] && <p className="text-xs text-slate-600 mb-1">{info}</p>}
        <Input
          id={id}
          type="number"
          min="0"
          step="any"
          value={value}
          onChange={(e) => setInputs((p) => ({ ...p, [id]: e.target.value }))}
        />
      </div>
    );
  }

  // Context events for setup screen
  const contextEvents = [
    { title: "Cloudbursts", desc: "Sudden intense rain events causing floods and landslides." },
    { title: "Heatwaves", desc: "Longer, more intense heat threatening health and crops." },
    { title: "Unseasonal storms", desc: "Storms shifting in timing and intensity affecting infrastructure." },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white text-slate-800">
      <header className="sticky top-0 z-50 backdrop-blur bg-white/70 border-b">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <h1 className="text-xl font-semibold">🌍 Carbon Footprint Tracker</h1>
          <nav className="flex items-center gap-2">
            {["Setup", "Input", "Results", "Insights", "Initiatives"].map((t) => (
              <button
                key={t}
                onClick={() => setActive(t)}
                className={`px-3 py-2 rounded-xl text-sm ${active === t ? "bg-slate-900 text-white" : "bg-white border hover:bg-slate-100"
                  }`}
              >
                {t}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        <AnimatePresence mode="wait">
          {active === "Setup" && (
            <motion.section key="setup" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <Card>
                <CardHeader>
                  <CardTitle>Context — Why this matters</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-slate-700">
                    Extreme weather events (cloudbursts, heatwaves, unseasonal storms) are becoming more frequent. This tool converts everyday activities into CO₂ so you can reduce and offset your impact.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {contextEvents.map((c, i) => (
                      <div key={i} className="p-3 bg-white border rounded-lg shadow-sm">
                        <h4 className="font-semibold text-sm">{c.title}</h4>
                        <p className="text-xs text-slate-600">{c.desc}</p>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-3 mt-2">
                    <Button className="rounded-xl" onClick={() => { setFrequency("Monthly"); setActive("Input"); }}>Start (Monthly)</Button>
                    <Button className="rounded-xl" onClick={() => setActive("Input")}>Start Tracking</Button>
                    <Button className="rounded-xl" onClick={resetAll}>Reset saved</Button>
                  </div>

                  <p className="text-xs text-slate-500">Tip: choose the frequency matching your source (monthly bill, daily screen time, weekly km...).</p>
                </CardContent>
              </Card>
            </motion.section>
          )}

          {active === "Input" && (
            <motion.section key="input" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <Card>
                <CardHeader>
                  <CardTitle>Enter Your Data {frequency ? `(${frequency})` : ""}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <FormInput label="Travel (km)" id="travel" value={inputs.travel} setInputs={setInputs} info={infoTips.travel} />
                  <FormInput label="Electricity (kWh)" id="electricity" value={inputs.electricity} setInputs={setInputs} info={infoTips.electricity} />
                  <FormInput label="Phone Usage — browsing/calls/apps (hrs)" id="phoneUsage" value={inputs.phoneUsage} setInputs={setInputs} info={infoTips.phoneUsage} />
                  <FormInput label="AI Usage (hrs)" id="aiUsage" value={inputs.aiUsage} setInputs={setInputs} info={infoTips.aiUsage} />
                  <FormInput label="Video Streaming (hrs)" id="videoStreaming" value={inputs.videoStreaming} setInputs={setInputs} info={infoTips.videoStreaming} />
                  <FormInput label="Water Usage (litres)" id="water" value={inputs.water} setInputs={setInputs} info={infoTips.water} />
                  <FormInput label="Trees planted / supported (count)" id="trees" value={inputs.trees} setInputs={setInputs} info={infoTips.trees} />

                  <div className="flex gap-2">
                    <Button className="w-full mt-2 rounded-xl" onClick={handleCalculate}>Calculate</Button>
                    <Button className="w-48 mt-2 rounded-xl" onClick={() => setFrequency("Daily")}>Daily</Button>
                    <Button className="w-48 mt-2 rounded-xl" onClick={() => setFrequency("Weekly")}>Weekly</Button>
                    <Button className="w-48 mt-2 rounded-xl" onClick={() => setFrequency("Monthly")}>Monthly</Button>
                  </div>

                  <p className="text-xs text-slate-500">Values are saved locally — you won't need to re-enter them next time unless you edit.</p>
                </CardContent>
              </Card>
            </motion.section>
          )}

          {active === "Results" && results && (
            <motion.section key="results" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <Card>
                <CardHeader>
                  <CardTitle>Your Yearly Carbon Footprint</CardTitle>
                </CardHeader>

                <CardContent className="space-y-4 text-sm">
                  <div>
                    <p>Travel: {results.yearlyTravel.toFixed(1)} kg CO₂</p>
                    <p>Electricity: {results.yearlyElectricity.toFixed(1)} kg CO₂</p>
                    <p>Internet & Devices: {results.yearlyInternet.toFixed(1)} kg CO₂</p>
                    <p>Water: {results.yearlyWater.toFixed(3)} kg CO₂</p>
                    <p>Tree Offset: -{results.treeOffset.toFixed(1)} kg CO₂</p>
                    <p className="font-semibold">Net Total: {results.netTotal.toFixed(1)} kg CO₂/year</p>
                    <p className="text-green-700">🌳 Trees required to fully offset: {results.treesRequired}</p>
                    <p>🌲 Equivalent forest area loss (approx): {results.forestM2.toFixed(1)} m²</p>
                    <p>🌡️ If everyone emitted like you, warming would increase by ≈ {results.tempPerMillion.toFixed(6)} °C per million people</p>
                  </div>

                  <div className="flex gap-2">
                    <Button onClick={editInputs}>✏️ Edit Inputs</Button>
                    <Button onClick={copyShareLink}>🔗 Copy Share Link</Button>
                    <Button onClick={() => { navigator.clipboard && navigator.clipboard.writeText(JSON.stringify(results)); alert("JSON copied"); }}>💾 Copy JSON</Button>
                    <Button onClick={resetAll}>🧹 Clear Saved</Button>
                  </div>

                  <div className="grid md:grid-cols-3 gap-4">
                    <div className="h-56">
                      <h4 className="text-sm font-medium">You</h4>
                      <ResponsiveContainer>
                        <PieChart>
                          <Pie
                            data={[
                              { name: "Travel", value: results.yearlyTravel },
                              { name: "Electricity", value: results.yearlyElectricity },
                              { name: "Internet", value: results.yearlyInternet },
                              { name: "Water", value: results.yearlyWater },
                            ]}
                            dataKey="value"
                            nameKey="name"
                            outerRadius={70}
                            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                          >
                            {COLORS.map((c, i) => <Cell key={i} fill={c} />)}
                          </Pie>
                          <Tooltip formatter={(v) => `${v.toFixed(1)} kg CO₂`} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="h-56">
                      <h4 className="text-sm font-medium">India Avg</h4>
                      <ResponsiveContainer>
                        <PieChart>
                          <Pie
                            data={[
                              { name: "Travel", value: results.indiaParams.travel },
                              { name: "Electricity", value: results.indiaParams.electricity },
                              { name: "Internet", value: results.indiaParams.internet },
                              { name: "Water", value: results.indiaParams.water },
                            ]}
                            dataKey="value"
                            nameKey="name"
                            outerRadius={70}
                            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                          >
                            {COLORS.map((c, i) => <Cell key={i} fill={c} />)}
                          </Pie>
                          <Tooltip formatter={(v) => `${v.toFixed(1)} kg CO₂`} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="h-56">
                      <h4 className="text-sm font-medium">World Avg</h4>
                      <ResponsiveContainer>
                        <PieChart>
                          <Pie
                            data={[
                              { name: "Travel", value: results.worldParams.travel },
                              { name: "Electricity", value: results.worldParams.electricity },
                              { name: "Internet", value: results.worldParams.internet },
                              { name: "Water", value: results.worldParams.water },
                            ]}
                            dataKey="value"
                            nameKey="name"
                            outerRadius={70}
                            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                          >
                            {COLORS.map((c, i) => <Cell key={i} fill={c} />)}
                          </Pie>
                          <Tooltip formatter={(v) => `${v.toFixed(1)} kg CO₂`} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="h-72">
                    <ResponsiveContainer>
                      <BarChart data={[
                        { name: "Travel", You: results.yearlyTravel, India: results.indiaParams.travel, World: results.worldParams.travel },
                        { name: "Electricity", You: results.yearlyElectricity, India: results.indiaParams.electricity, World: results.worldParams.electricity },
                        { name: "Internet", You: results.yearlyInternet, India: results.indiaParams.internet, World: results.worldParams.internet },
                        { name: "Water", You: results.yearlyWater, India: results.indiaParams.water, World: results.worldParams.water },
                      ]}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="You" fill="#8884d8" />
                        <Bar dataKey="India" fill="#82ca9d" />
                        <Bar dataKey="World" fill="#ffc658" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {friendResults && (
                    <div className="mt-4 p-3 border rounded-lg bg-slate-50">
                      <h3 className="font-semibold mb-2">Friend's results (loaded from shared link)</h3>
                      <p>Friend’s Net Total: {friendResults.netTotal.toFixed(1)} kg CO₂/year</p>
                      <p>Friend’s Forest equivalent: {friendResults.forestM2.toFixed(1)} m²</p>

                      <div className="mt-2 h-48">
                        <ResponsiveContainer>
                          <BarChart data={[
                            { name: "You", value: results.netTotal },
                            { name: "Friend", value: friendResults.netTotal },
                          ]}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="name" />
                            <YAxis />
                            <Tooltip />
                            <Bar dataKey="value" fill="#8884d8" />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.section>
          )}

          {active === "Insights" && (
            <motion.section key="insights" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <Card>
                <CardHeader>
                  <CardTitle>Insights & Ways to Reduce</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600 space-y-2">
                  <p>⚡ Use energy-efficient appliances and LED lighting.</p>
                  <p>🚶‍♂️ Walk, cycle or carpool for short trips.</p>
                  <p>💧 Fix leaks and prefer low-flow fixtures.</p>
                  <p>📶 Lower streaming quality when possible; prefer audio for podcasts.</p>

                  <div className="mt-3">
                    <h4 className="font-semibold">Neutralization ideas</h4>
                    <ul className="list-disc ml-6">
                      <li>Support verified carbon-offset projects (REDD+, renewable installations).</li>
                      <li>Install rooftop solar or switch to green energy plans.</li>
                      <li>Compost food waste to reduce methane emissions.</li>
                      <li>Plant native trees & restore habitats locally.</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </motion.section>
          )}

          {active === "Initiatives" && (
            <motion.section key="initiatives" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <Card>
                <CardHeader>
                  <CardTitle>Take Action & Community Ideas</CardTitle>
                </CardHeader>

                <CardContent className="text-sm text-slate-700 space-y-3">
                  <p>🌱 Add your own ideas to neutralize carbon footprint. Ideas are stored locally on your device.</p>

                  <div>
                    <h4 className="font-semibold">Suggested actions</h4>
                    <ul className="list-disc ml-6">
                      <li>Plant native trees or support reforestation programs.</li>
                      <li>Switch to renewable electricity plans.</li>
                      <li>Start a local carpool or bike-to-work initiative.</li>
                      <li>Reduce single-use plastics and practice recycling.</li>
                    </ul>
                  </div>

                  <div className="mt-3">
                    <h4 className="font-semibold">Add your idea</h4>
                    <div className="flex gap-2">
                      <input className="border rounded-lg p-2 flex-1" placeholder="💡 Add an idea..." value={userIdea} onChange={(e) => setUserIdea(e.target.value)} />
                      <Button onClick={addUserIdea}>Add</Button>
                    </div>

                    {userIdeas.length > 0 && (
                      <div className="mt-3">
                        <h5 className="font-semibold">Your ideas</h5>
                        <ul className="list-disc ml-6">
                          {userIdeas.map((u, i) => <li key={i} className="text-sm">{u}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 text-xs text-slate-500">
                    Note: To share ideas across users you'd need a backend; currently ideas stay on this device for privacy.
                  </div>
                </CardContent>
              </Card>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
