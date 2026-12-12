// Données de démonstration pour tester les analyses Fina.
//   node --env-file=.env.local scripts/seed-demo.mjs          → insère ~7 mois de transactions + souhaits
//   node --env-file=.env.local scripts/seed-demo.mjs --clean  → supprime uniquement les données de démo
// Les lignes de démo sont repérées par created_at = DEMO_MARK (jamais affiché dans l'app).
// Les catégories et les réglages existants ne sont pas modifiés.
import { neon } from "@neondatabase/serverless";

const DEMO_MARK = "2000-01-01T00:00:00Z";
const MONTHS_BACK = 7; // périodes complètes avant la période en cours

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL manquant (lancer avec --env-file=.env.local)");
const sql = neon(url);
const host = new URL(url).host;

if (process.argv.includes("--clean")) {
  const t = await sql`delete from transactions where created_at = ${DEMO_MARK} returning id`;
  const w = await sql`delete from wishes where created_at = ${DEMO_MARK} returning id`;
  console.log(`[${host}] supprimé : ${t.length} transactions, ${w.length} souhaits de démo.`);
  process.exit(0);
}

const [{ n }] = await sql`select count(*)::int n from transactions where created_at = ${DEMO_MARK}`;
if (n > 0) {
  console.error(`Des données de démo existent déjà (${n} transactions). Lancer d'abord avec --clean.`);
  process.exit(1);
}

// ---------- Aléatoire déterministe (mêmes données à chaque lancement) ----------
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const between = (min, max, step = 500) => Math.round((min + rand() * (max - min)) / step) * step;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;

// ---------- Dates ----------
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Libreville" }).format(new Date());
const toISO = (d) => d.toISOString().slice(0, 10);
const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
};

const [setting] = await sql`select value from settings where key = 'monthStartDay'`;
const startDay = Number(setting?.value) || 1;

// Début de la période en cours, puis on recule de MONTHS_BACK périodes
const t = new Date(`${today}T00:00:00Z`);
let first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), startDay));
if (toISO(first) > today) first.setUTCMonth(first.getUTCMonth() - 1);
first.setUTCMonth(first.getUTCMonth() - MONTHS_BACK);
const periodStarts = Array.from({ length: MONTHS_BACK + 1 }, (_, i) => {
  const d = new Date(first);
  d.setUTCMonth(d.getUTCMonth() + i);
  return toISO(d);
});

// ---------- Catégories existantes ----------
const cats = await sql`select id, name from categories where archived = false`;
const catId = (name) => cats.find((c) => c.name === name)?.id ?? null;

const rows = [];
function add(type, date, amount, category, note, paymentMethod = "Espèces") {
  if (date > today) return; // pas d'opération dans le futur
  rows.push({ type, amount, category_id: catId(category), date, note, payment_method: paymentMethod, created_at: DEMO_MARK });
}

periodStarts.forEach((start, idx) => {
  const isLast = idx === periodStarts.length - 1;
  const month = new Date(`${addDays(start, 10)}T00:00:00Z`).getUTCMonth(); // mois « dominant » de la période
  const day = (n) => addDays(start, n);

  // Revenus
  add("income", day(0), 305000, "Salaire", "Salaire", "Virement");
  for (let i = 0; i < 2 + Math.floor(rand() * 2); i++) add("income", day(between(3, 27, 1)), between(15000, 25000, 5000), "Cours", "Cours particuliers", pick(["Espèces", "Airtel Money"]));
  if (idx === 2 || idx === 5) add("income", day(between(8, 20, 1)), between(60000, 120000, 5000), "Freelance", "Mission site web", "Virement");

  // Charges fixes
  add("expense", day(2), 90000, "Logement", "Loyer", "Virement");
  add("expense", day(3), 25000, "Wifi", "Box internet", "Airtel Money");
  add("expense", day(6), 6500, "Netflix Prime", "Abonnement Netflix", "Carte bancaire");
  add("expense", day(10), 30000, "Tontine", "Tontine du mois", "Espèces");
  add("expense", day(between(12, 16, 1)), between(15000, 26000), "Eau & électricité", "Facture SEEG", "Moov Money");

  // Courant
  for (let d = 0; d < 31; d += between(3, 4, 1)) add("expense", day(d), between(6000, 20000), "Alimentation", pick(["Marché Mont-Bouët", "Supermarché", "Marché de Nkembo", "Boulangerie"]), pick(["Espèces", "Espèces", "Airtel Money"]));
  for (let d = 0; d < 31; d += between(1, 2, 1)) add("expense", day(d), between(500, 2000, 100), "Transport", pick(["Taxi", "Clando", "Taxi bureau"]));
  for (let i = 0; i < 4; i++) add("expense", day(i * 7 + 1), pick([2000, 3000, 5000]), "Communication", pick(["Crédit Airtel", "Forfait data"]), "Airtel Money");
  add("expense", day(between(4, 12, 1)), between(10000, 25000, 1000), "Elyana", pick(["Fournitures Elyana", "Vêtements Elyana", "Sortie Elyana"]));
  add("expense", day(between(14, 24, 1)), between(10000, 25000, 1000), "Nathan", pick(["Cantine Nathan", "Chaussures Nathan", "Jouet Nathan"]));
  if (chance(0.7)) add("expense", day(between(5, 25, 1)), between(5000, 15000, 1000), "Boss", "Contribution Boss");

  // Ponctuel
  if (chance(0.4)) add("expense", day(between(3, 25, 1)), between(5000, 18000), "Santé", pick(["Pharmacie", "Consultation"]));
  if (chance(0.35)) add("expense", day(between(3, 25, 1)), between(10000, 35000, 1000), "Habillement", pick(["Pagnes", "Chemises", "Chaussures"]));
  for (let i = 0; i < 2 + Math.floor(rand() * 2); i++) add("expense", day(between(5, 28, 1)), between(5000, 15000), "Loisirs & sorties", pick(["Sortie bord de mer", "Maquis", "Anniversaire"]));
  if (chance(0.5)) add("expense", day(between(3, 25, 1)), between(2000, 10000), "Divers", pick(["Quincaillerie", "Cadeau", "Coiffeur"]));

  // Rentrée scolaire (septembre)
  if (month === 8) {
    add("expense", day(between(3, 10, 1)), 85000, "Éducation", "Frais de scolarité", "Virement");
    add("expense", day(between(5, 15, 1)), 45000, "Éducation", "Fournitures scolaires");
  }

  // Période en cours : dérive sur les sorties + une grosse dépense imprévue (pour les « points d'attention »)
  if (isLast) {
    add("expense", day(between(5, 12, 1)), 45000, "Divers", "Réparation téléphone", "Airtel Money");
    for (let i = 0; i < 3; i++) add("expense", day(between(1, 16, 1)), between(12000, 22000), "Loisirs & sorties", pick(["Fête de fin d'année", "Sortie restaurant", "Concert"]));
  }
});

const wishes = [
  { name: "Téléphone Samsung A56", estimated_price: 185000, saved_amount: 40000, priority: 1, target_date: "2027-03-31", status: "epargne", note: "Le mien est fissuré" },
  { name: "Réfrigérateur", estimated_price: 260000, saved_amount: 0, priority: 2, target_date: "2027-06-30", status: "envie", note: null },
  { name: "Ordinateur portable", estimated_price: 450000, saved_amount: 100000, priority: 2, target_date: null, status: "epargne", note: "Pour le freelance" },
  { name: "Voyage à Franceville", estimated_price: 120000, saved_amount: 15000, priority: 3, target_date: "2027-08-15", status: "envie", note: "Vacances en famille" },
  { name: "Ventilateur", estimated_price: 35000, saved_amount: 35000, priority: 2, target_date: null, status: "achete", note: null },
].map((w) => ({ ...w, purchased_at: w.status === "achete" ? addDays(today, -40) : null, created_at: DEMO_MARK }));

await sql`
  insert into transactions (type, amount, category_id, date, note, payment_method, created_at)
  select * from json_to_recordset(${JSON.stringify(rows)}::json)
    as x(type text, amount bigint, category_id int, date date, note text, payment_method text, created_at timestamptz)`;
await sql`
  insert into wishes (name, estimated_price, saved_amount, priority, target_date, status, note, purchased_at, created_at)
  select * from json_to_recordset(${JSON.stringify(wishes)}::json)
    as x(name text, estimated_price bigint, saved_amount bigint, priority int, target_date date, status text, note text, purchased_at date, created_at timestamptz)`;

const missing = [...new Set(rows.filter((r) => r.category_id === null).map((r) => r.note))];
console.log(`[${host}] inséré : ${rows.length} transactions (${periodStarts[0]} → ${today}), ${wishes.length} souhaits.`);
if (missing.length) console.log("Sans catégorie (nom introuvable) :", missing.join(", "));
