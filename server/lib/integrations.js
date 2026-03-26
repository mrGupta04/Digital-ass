const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");

const DATA_FILE = path.join(__dirname, "..", "data", "store.json");
const SUPABASE_STATE_KEY = "primary";

const defaultStore = {
  users: [],
  scores: [],
  charities: [],
  draws: [],
  proofs: [],
  contributions: [],
  donations: [],
  rollover5: 0
};

function cloneDefaultStore() {
  return JSON.parse(JSON.stringify(defaultStore));
}

function normalizeStore(store) {
  return {
    ...cloneDefaultStore(),
    ...(store || {})
  };
}

function loadFileStore() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    return normalizeStore(JSON.parse(raw));
  } catch {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultStore, null, 2));
    return cloneDefaultStore();
  }
}

function saveFileStore(store) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function getSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return null;
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

async function loadStore() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return loadFileStore();
  }

  const { data, error } = await supabase
    .from("app_state")
    .select("data")
    .eq("id", SUPABASE_STATE_KEY)
    .maybeSingle();

  if (error) {
    // If table does not exist yet, still allow local execution fallback.
    return loadFileStore();
  }

  if (!data?.data) {
    const store = loadFileStore();
    await saveStore(store);
    return store;
  }

  return normalizeStore(data.data);
}

async function saveStore(store) {
  const supabase = getSupabaseClient();
  if (!supabase) {
    saveFileStore(store);
    return;
  }

  const { error } = await supabase.from("app_state").upsert(
    {
      id: SUPABASE_STATE_KEY,
      data: store,
      updated_at: new Date().toISOString()
    },
    { onConflict: "id" }
  );

  if (error) {
    // Fall back to local file so data is not lost during setup errors.
    saveFileStore(store);
  }
}

function getMailerTransport() {
  if (process.env.SMTP_HOST && process.env.SMTP_PORT) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
          }
        : undefined
    });
  }

  // Local/dev fallback that logs messages and never fails due to missing SMTP.
  return nodemailer.createTransport({ jsonTransport: true });
}

async function sendEmail({ to, subject, text }) {
  if (!to) {
    return;
  }

  const transporter = getMailerTransport();
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || "no-reply@golfcharity.local",
    to,
    subject,
    text
  });
}

module.exports = {
  loadStore,
  saveStore,
  sendEmail,
  cloneDefaultStore
};
