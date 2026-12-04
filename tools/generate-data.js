/*
  CabSense demo data generator.
  Run with:  node tools/generate-data.js
  It writes fictional records to data/*.json and a browser copy to data/dataset.js
  (dataset.js lets the site work even when opened without a web server).

  A seeded random generator is used, so every run produces the SAME data.
*/
const fs = require("fs");
const path = require("path");

// Small deterministic pseudo random generator (mulberry32).
function makeRandom(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Approximate centres of real Ahmedabad neighbourhoods (public geography only).
const AREAS = [
  ["Bopal", 23.0333, 72.4647], ["South Bopal", 23.0195, 72.4710], ["Shela", 23.0050, 72.4560],
  ["Satellite", 23.0300, 72.5180], ["Vastrapur", 23.0395, 72.5290], ["Thaltej", 23.0500, 72.5080],
  ["Bodakdev", 23.0400, 72.5100], ["Prahlad Nagar", 23.0120, 72.5070], ["Vejalpur", 23.0020, 72.5230],
  ["Navrangpura", 23.0365, 72.5610], ["Naranpura", 23.0580, 72.5560], ["Memnagar", 23.0500, 72.5350],
  ["Ghatlodia", 23.0700, 72.5420], ["Gota", 23.1020, 72.5400], ["Chandkheda", 23.1090, 72.5850],
  ["Motera", 23.0960, 72.5970], ["Sabarmati", 23.0800, 72.5870], ["Paldi", 23.0130, 72.5640],
  ["Ambawadi", 23.0230, 72.5500], ["Maninagar", 22.9960, 72.6030], ["Isanpur", 22.9790, 72.6000],
  ["Nikol", 23.0450, 72.6700], ["Naroda", 23.0700, 72.6600], ["Vastral", 23.0010, 72.6610],
  ["Bapunagar", 23.0350, 72.6330], ["Science City", 23.0780, 72.4950]
];

const FIRST = ["Aarav","Ananya","Vihaan","Diya","Kabir","Isha","Arjun","Meera","Rohan","Kavya","Dev","Saanvi","Yash","Nisha","Harsh","Riya","Neel","Tara","Om","Pooja","Jay","Krisha","Parth","Hetal","Manav","Zoya","Aditya","Bhavna","Chirag","Dhruvi","Eshan","Falguni","Gaurav","Hiral","Ishaan","Jinal","Karan","Lata","Mihir","Naina","Ojas","Palak","Rahul","Sneha","Tanmay","Urvi","Varun","Wafa","Yamini","Zubin"];
const LAST = ["Shah","Patel","Desai","Mehta","Joshi","Trivedi","Parmar","Rao","Iyer","Khan","Bhatt","Vyas","Pandya","Chauhan","Solanki","Nair","Dave","Kapadia","Thakkar","Gandhi","Sheth","Modi","Amin","Raval"];
const DEPARTMENTS = ["Engineering","Support","Finance","Operations","Design","Sales","Data","HR"];
const DRIVER_FIRST = ["Ramesh","Suresh","Mahesh","Bharat","Dinesh","Kiran","Prakash","Jignesh","Hitesh","Naresh","Mukesh","Vipul","Raju","Imran","Salim","Ashok","Pankaj","Sanjay","Nilesh","Ketan","Bhavesh","Arvind","Dilip","Rakesh","Hemant","Manoj","Anil","Vinod","Lalit","Girish"];

const WORKPLACES = [
  { id: "W1", name: "Northgate Tech Park", address: "SG Highway, Ahmedabad", lat: 23.0469, lng: 72.5165 },
  { id: "W2", name: "Riverside Office", address: "Ashram Road, Ahmedabad", lat: 23.0338, lng: 72.5714 }
];

// Times are minutes after midnight of the service day (IST).
// An end time smaller than the start time means the shift ends the next day.
const SHIFTS = [
  { id: "S1", name: "Morning", start: 9 * 60, end: 18 * 60, bufferMin: 10 },
  { id: "S2", name: "Afternoon", start: 14 * 60, end: 23 * 60, bufferMin: 10 },
  { id: "S3", name: "Night", start: 22 * 60, end: 7 * 60, bufferMin: 15 }
];

function build(config) {
  const random = makeRandom(config.seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const jitter = (km) => (random() - 0.5) * 2 * (km / 111);

  const employees = [];
  for (let i = 1; i <= config.employees; i++) {
    const area = AREAS[Math.floor(random() * AREAS.length)];
    const id = "E" + String(i).padStart(4, "0");
    const first = FIRST[(i * 7 + Math.floor(random() * 5)) % FIRST.length];
    const last = pick(LAST);
    const shiftRoll = random();
    const shiftId = shiftRoll < 0.5 ? "S1" : shiftRoll < 0.8 ? "S2" : "S3";
    employees.push({
      id,
      name: first + " " + last,
      department: pick(DEPARTMENTS),
      shiftId,
      workplaceId: random() < 0.62 ? "W1" : "W2",
      address: area[0] + ", Ahmedabad",
      lat: +(area[1] + jitter(1.1)).toFixed(5),
      lng: +(area[2] + jitter(1.1)).toFixed(5),
      transportRequired: random() > 0.08
    });
  }

  // Two deliberate edge cases for the planner to handle and report.
  if (employees.length > 20) {
    employees[17].lat = null; employees[17].lng = null; employees[17].address = "Address not verified";
    // Same pickup point as another employee (shared building).
    employees[10].transportRequired = true;
    employees[11].lat = employees[10].lat; employees[11].lng = employees[10].lng;
    employees[11].address = employees[10].address; employees[11].shiftId = employees[10].shiftId;
    employees[11].workplaceId = employees[10].workplaceId; employees[11].transportRequired = true;
  }

  const drivers = [];
  const vehicles = [];
  for (let i = 1; i <= config.vehicles; i++) {
    const did = "D" + String(i).padStart(3, "0");
    const vid = "V" + String(i).padStart(3, "0");
    drivers.push({ id: did, name: DRIVER_FIRST[(i - 1) % DRIVER_FIRST.length] + " " + pick(LAST), phone: "+91 98" + String(10000000 + Math.floor(random() * 89999999)).slice(0, 8), licence: "GJ01-" + (2015 + (i % 9)) + "-" + String(100000 + i * 37) });
    const typeRoll = random();
    const type = typeRoll < 0.55 ? "Sedan" : typeRoll < 0.85 ? "SUV" : "Van";
    const capacity = type === "Sedan" ? 4 : type === "SUV" ? 6 : 8;
    const depot = pick(AREAS);
    vehicles.push({
      id: vid,
      registration: "GJ 01 " + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + ((i * 3) % 26)) + " " + String(1000 + i * 73).slice(-4),
      type,
      capacity,
      driverId: did,
      available: true,
      lat: +(depot[1] + jitter(0.6)).toFixed(5),
      lng: +(depot[2] + jitter(0.6)).toFixed(5)
    });
  }
  return { workplaces: WORKPLACES, shifts: SHIFTS, employees, drivers, vehicles };
}

const small = build({ seed: 2026, employees: 140, vehicles: 16 });
const full = build({ seed: 2026, employees: 500, vehicles: 50 });

// Demo accounts link to real records in BOTH datasets (E0001 and D001 exist in both).
const demoAccounts = [
  { email: "manager@cabsense.demo", role: "manager", name: "Neha Kapadia", linkedId: null },
  { email: "employee@cabsense.demo", role: "employee", name: small.employees[0].name, linkedId: "E0001" },
  { email: "driver@cabsense.demo", role: "driver", name: small.drivers[0].name, linkedId: "D001" }
];
// Keep the demo employee identical in both datasets and make sure they ride.
full.employees[0] = { ...small.employees[0], transportRequired: true };
small.employees[0].transportRequired = true;
small.employees[0].shiftId = "S1"; // demo rider uses the Morning shift
full.employees[0] = { ...small.employees[0] };
full.drivers[0] = { ...small.drivers[0] };

const out = path.join(__dirname, "..", "data");
const write = (name, value) => fs.writeFileSync(path.join(out, name), JSON.stringify(value, null, 1));
write("employees.json", full.employees);
write("employees-small.json", small.employees);
write("vehicles.json", full.vehicles);
write("vehicles-small.json", small.vehicles);
write("drivers.json", full.drivers);
write("drivers-small.json", small.drivers);
write("shifts.json", SHIFTS);
write("workplaces.json", WORKPLACES);
write("demo-accounts.json", demoAccounts);

const browserCopy = "/* Generated by tools/generate-data.js. Same content as the JSON files. Do not edit by hand. */\n" +
  "window.CABSENSE_DATA = " + JSON.stringify({ small, full, demoAccounts }) + ";\n";
fs.writeFileSync(path.join(out, "dataset.js"), browserCopy);
console.log("Small:", small.employees.length, "employees,", small.vehicles.length, "vehicles");
console.log("Full:", full.employees.length, "employees,", full.vehicles.length, "vehicles");
