// assets/js/db.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getFirestore,
  doc,
  collection,
  getDoc,
  getDocs,
  query,
  where,
  runTransaction,
  serverTimestamp,
  documentId, // ✅ ajuste: usar documentId() para filtrar por ID de documento
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCcWfA1fgBAqMczfdXl1aWme2a7YWY_elM",
  authDomain: "los-chairuses.firebaseapp.com",
  projectId: "los-chairuses",
  storageBucket: "los-chairuses.firebasestorage.app",
  messagingSenderId: "707350369266",
  appId: "1:707350369266:web:1c04bacedefb96018a516b",
  measurementId: "G-4PT6RCWLC3",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

export const QUINTA_ID = "quinta_1";

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function formatYMD(date) {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

export function parseYMD(ymd) {
  const [y, m, d] = String(ymd).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function listDates(ymdStart, dias) {
  const start = parseYMD(ymdStart);
  const d = Math.max(1, Number(dias || 1));
  const out = [];
  for (let i = 0; i < d; i++) {
    const tmp = new Date(start);
    tmp.setDate(start.getDate() + i);
    out.push(formatYMD(tmp));
  }
  return out;
}

function quintasDocRef() {
  return doc(db, "quintas", QUINTA_ID);
}

function disponibilidadDocRef(ymd) {
  return doc(db, "quintas", QUINTA_ID, "disponibilidad", ymd);
}

function reservasColRef() {
  return collection(db, "quintas", QUINTA_ID, "reservas");
}

// ✅ ajuste clave: usar documentId() en vez de FieldPath.documentId()
export async function getBusyDatesByRange(ymdStart, ymdEnd) {
  const q = query(
    collection(db, "quintas", QUINTA_ID, "disponibilidad"),
    where(documentId(), ">=", ymdStart),
    where(documentId(), "<=", ymdEnd)
  );

  const snap = await getDocs(q);
  const busy = new Set();
  snap.forEach((d) => busy.add(d.id)); // si existe doc => ocupado
  return busy;
}

export async function checkRangeAvailable(ymdStart, dias) {
  const dates = listDates(ymdStart, dias);
  const checks = await Promise.all(
    dates.map((d) => getDoc(disponibilidadDocRef(d)))
  );
  const busy = checks.some((s) => s.exists());
  return { ok: !busy, dates };
}

export async function createReservaAndBlockDays({
  plan,
  base,
  nombre,
  telefono,
  personas,
  fechaInicio,
  dias,
  nota,
  total,
  dep,
  rest,
}) {
  const qref = quintasDocRef();
  const reservasCol = reservasColRef();

  const dates = listDates(fechaInicio, dias);
  const fechaFin = dates[dates.length - 1];

  return await runTransaction(db, async (tx) => {
    const qSnap = await tx.get(qref);
    if (!qSnap.exists()) {
      tx.set(qref, { creadoEn: serverTimestamp() }, { merge: true });
    }

    // validar que ninguno de los días ya esté ocupado
    for (const d of dates) {
      const dRef = disponibilidadDocRef(d);
      const dSnap = await tx.get(dRef);
      if (dSnap.exists()) {
        throw new Error("FECHA_OCUPADA");
      }
    }

    const reservaRef = doc(reservasCol);

    tx.set(reservaRef, {
      plan: { nombre: plan, base: Number(base) },
      fechaInicio,
      fechaFin,
      dias: Number(dias),
      fechas: dates,
      cliente: {
        nombre: String(nombre || "").trim(),
        telefono: String(telefono || "").trim(),
        personas: Number(personas),
        nota: String(nota || "").trim() || "-",
      },
      pagos: {
        total: Number(total),
        reserva50: Number(dep),
        restante50: Number(rest),
      },
      estado: "pendiente",
      creadoEn: serverTimestamp(),
      actualizadoEn: serverTimestamp(),
      creadoPor: "web",
      control: {
        checkInAt: null,
        checkOutAt: null,
      },
    });

    // bloquear días (crear docs en disponibilidad)
    for (const d of dates) {
      tx.set(disponibilidadDocRef(d), {
        estado: "ocupado",
        reservaId: reservaRef.id,
        fecha: d,
        plan,
        creadoEn: serverTimestamp(),
      });
    }

    return { reservaId: reservaRef.id, dates, fechaFin };
  });
}
