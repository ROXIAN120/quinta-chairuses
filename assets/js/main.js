import {
  getBusyDatesByRange,
  checkRangeAvailable,
  createReservaAndBlockDays,
  formatYMD,
  parseYMD,
} from "./db.js";

const WHATSAPP_NUMBER = "59169706213";
const EXTRA_PER_DAY = 400;

const burger = document.getElementById("burger");
const menu = document.getElementById("menu");
burger?.addEventListener("click", () => menu.classList.toggle("isOpen"));
menu?.addEventListener("click", (e) => {
  if (e.target.tagName === "A") menu.classList.remove("isOpen");
});

document.getElementById("year").textContent = new Date().getFullYear();

const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightboxImg");
const closeLightbox = document.getElementById("closeLightbox");
document.querySelectorAll(".gItem").forEach((btn) => {
  btn.addEventListener("click", () => {
    lightboxImg.src = btn.getAttribute("data-full");
    lightbox.classList.add("isOpen");
    lightbox.setAttribute("aria-hidden", "false");
  });
});
closeLightbox?.addEventListener("click", () => {
  lightbox.classList.remove("isOpen");
  lightbox.setAttribute("aria-hidden", "true");
});
lightbox?.addEventListener("click", (e) => {
  if (e.target === lightbox) {
    lightbox.classList.remove("isOpen");
    lightbox.setAttribute("aria-hidden", "true");
  }
});

const openVideo = document.getElementById("openVideo");
const videoModal = document.getElementById("videoModal");
const closeVideo = document.getElementById("closeVideo");
const videoWrap = document.getElementById("videoWrap");

const DRIVE_PREVIEW_URL =
  "https://drive.google.com/file/d/1ZFyWXOJ6Jq96XOheFez5yoDarjsDkxCH/preview";

function openVideoModal() {
  videoWrap.innerHTML = `
    <iframe src="${DRIVE_PREVIEW_URL}" title="Video Tour" allow="autoplay" allowfullscreen></iframe>
  `;
  videoModal.classList.add("isOpen");
  videoModal.setAttribute("aria-hidden", "false");
}
function closeVideoModal() {
  videoModal.classList.remove("isOpen");
  videoModal.setAttribute("aria-hidden", "true");
  videoWrap.innerHTML = "";
}
openVideo?.addEventListener("click", openVideoModal);
closeVideo?.addEventListener("click", closeVideoModal);
videoModal?.addEventListener("click", (e) => {
  if (e.target === videoModal) closeVideoModal();
});

function money(n) {
  return `Bs ${Number(n).toFixed(0)}`;
}

function calcTotals(base, dias) {
  const d = Math.max(1, Number(dias || 1));
  const extraDays = Math.max(0, d - 1);
  const extra = extraDays * EXTRA_PER_DAY;
  const total = Number(base) + extra;
  const dep = total * 0.5;
  const rest = total - dep;
  return { extraDays, extra, total, dep, rest };
}

/* ===== Calendario ===== */
const calTitle = document.getElementById("calTitle");
const calGrid = document.getElementById("calGrid");
const calPrev = document.getElementById("calPrev");
const calNext = document.getElementById("calNext");
const calHint = document.getElementById("calHint");

let viewDate = new Date();
viewDate.setDate(1);

let busySet = new Set();
let selectedYMD = "";

const DOW = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MONTHS = [
  "Enero","Febrero","Marzo","Abril","Mayo","Junio",
  "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"
];

function getMonthRangeYMD(date) {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return { start: formatYMD(first), end: formatYMD(last) };
}

function mondayIndex(jsDay) {
  return jsDay === 0 ? 6 : jsDay - 1;
}

function buildCalendarUI(date) {
  const y = date.getFullYear();
  const m = date.getMonth();
  calTitle.textContent = `${MONTHS[m]} ${y}`;

  calGrid.innerHTML = "";
  for (const d of DOW) {
    const cell = document.createElement("div");
    cell.className = "calCell calDow";
    cell.textContent = d;
    calGrid.appendChild(cell);
  }

  const first = new Date(y, m, 1);
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const offset = mondayIndex(first.getDay());

  for (let i = 0; i < offset; i++) {
    const empty = document.createElement("div");
    empty.className = "calCell calEmpty";
    empty.textContent = "";
    calGrid.appendChild(empty);
  }

  const todayYMD = formatYMD(new Date());

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(y, m, day);
    const ymd = formatYMD(d);

    const cell = document.createElement("div");
    cell.className = "calCell calDay";
    cell.textContent = String(day);

    const isBusy = busySet.has(ymd);
    const isPast = ymd < todayYMD;

    if (isBusy) cell.classList.add("isBusy");
    if (isPast) cell.classList.add("isPast");
    if (ymd === selectedYMD) cell.classList.add("isSelected");

    if (!isBusy && !isPast) {
      cell.addEventListener("click", () => {
        selectedYMD = ymd;
        setBookingDateFromCalendar(ymd);
        refreshCalendarOnly();
        calHint.textContent = `Seleccionaste: ${ymd}. Ahora elige un paquete y reserva.`;
      });
    } else {
      cell.addEventListener("click", () => {
        if (isBusy) calHint.textContent = `El ${ymd} está ocupado.`;
        if (isPast) calHint.textContent = `El ${ymd} ya pasó.`;
      });
    }

    calGrid.appendChild(cell);
  }
}

async function loadMonthBusyAndRender() {
  calHint.textContent = "Cargando disponibilidad...";
  const { start, end } = getMonthRangeYMD(viewDate);
  try {
    busySet = await getBusyDatesByRange(start, end);
    buildCalendarUI(viewDate);
    calHint.textContent = "Listo. Selecciona un día disponible.";
  } catch (e) {
    console.error(e);
    calHint.textContent = "No se pudo cargar disponibilidad. Revisa tu conexión/reglas de Firestore.";
  }
}

function refreshCalendarOnly() {
  buildCalendarUI(viewDate);
}

calPrev?.addEventListener("click", () => {
  viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1);
  loadMonthBusyAndRender();
});
calNext?.addEventListener("click", () => {
  viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1);
  loadMonthBusyAndRender();
});

/* ===== Booking modal ===== */
const bookingModal = document.getElementById("bookingModal");
const closeBooking = document.getElementById("closeBooking");
const bookingForm = document.getElementById("bookingForm");

const bkTitle = document.getElementById("bkTitle");
const bkSubtitle = document.getElementById("bkSubtitle");
const bkPlan = document.getElementById("bkPlan");
const bkBase = document.getElementById("bkBase");
const bkDias = document.getElementById("bkDias");
const bkFecha = document.getElementById("bkFecha");
const bkInfo = document.getElementById("bkInfo");
const bkSendBtn = document.getElementById("bkSendBtn");

const sumBase = document.getElementById("sumBase");
const sumExtra = document.getElementById("sumExtra");
const sumTotal = document.getElementById("sumTotal");
const sumDep = document.getElementById("sumDep");
const sumRest = document.getElementById("sumRest");

function setBookingDateFromCalendar(ymd) {
  if (bkFecha) bkFecha.value = ymd;
}

function renderSummary(base, dias) {
  const { extra, total, dep, rest } = calcTotals(base, dias);
  sumBase.textContent = money(base);
  sumExtra.textContent = money(extra);
  sumTotal.textContent = money(total);
  sumDep.textContent = money(dep);
  sumRest.textContent = money(rest);
}

function openBooking(plan, base, horas, habs) {
  bkTitle.textContent = `Reserva: ${plan}`;
  bkSubtitle.textContent = `${horas} · ${habs} · Día extra + Bs ${EXTRA_PER_DAY}`;
  bkPlan.value = plan;
  bkBase.value = base;

  bookingForm.reset();
  bkDias.value = "1";

  if (selectedYMD) bkFecha.value = selectedYMD;

  bkInfo.textContent = "";
  renderSummary(base, 1);

  bookingModal.classList.add("isOpen");
  bookingModal.setAttribute("aria-hidden", "false");
}

function closeBookingModal() {
  bookingModal.classList.remove("isOpen");
  bookingModal.setAttribute("aria-hidden", "true");
  bkInfo.textContent = "";
}

document.querySelectorAll(".js-reservar").forEach((btn) => {
  btn.addEventListener("click", () => {
    const plan = btn.dataset.plan;
    const base = Number(btn.dataset.base);
    const horas = btn.dataset.horas || "Día completo";
    const habs = btn.dataset.habs || "";
    openBooking(plan, base, horas, habs);
  });
});

closeBooking?.addEventListener("click", closeBookingModal);
bookingModal?.addEventListener("click", (e) => {
  if (e.target === bookingModal) closeBookingModal();
});

bkDias?.addEventListener("input", () => {
  const base = Number(bkBase.value || 0);
  renderSummary(base, bkDias.value);
});

bkFecha?.addEventListener("change", async () => {
  const fecha = bkFecha.value;
  const dias = Number(bkDias.value || 1);
  if (!fecha) return;

  bkInfo.textContent = "Verificando disponibilidad...";
  try {
    const { ok } = await checkRangeAvailable(fecha, dias);
    bkInfo.textContent = ok ? "✅ Disponible" : "⛔ No disponible (ya reservado)";
    bkInfo.className = ok ? "bkInfo ok" : "bkInfo bad";
  } catch (e) {
    console.error(e);
    bkInfo.textContent = "No se pudo verificar. Revisa reglas de Firestore.";
    bkInfo.className = "bkInfo bad";
  }
});

bkDias?.addEventListener("change", async () => {
  const base = Number(bkBase.value || 0);
  renderSummary(base, bkDias.value);

  const fecha = bkFecha.value;
  const dias = Number(bkDias.value || 1);
  if (!fecha) return;

  bkInfo.textContent = "Verificando disponibilidad...";
  try {
    const { ok } = await checkRangeAvailable(fecha, dias);
    bkInfo.textContent = ok ? "✅ Disponible" : "⛔ No disponible (ya reservado)";
    bkInfo.className = ok ? "bkInfo ok" : "bkInfo bad";
  } catch (e) {
    console.error(e);
    bkInfo.textContent = "No se pudo verificar. Revisa reglas de Firestore.";
    bkInfo.className = "bkInfo bad";
  }
});

bookingForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const data = new FormData(bookingForm);

  const plan = data.get("plan");
  const base = Number(data.get("base") || 0);
  const nombre = data.get("nombre");
  const telefono = data.get("telefono");
  const fecha = data.get("fecha");
  const personas = data.get("personas");
  const dias = Number(data.get("dias") || 1);
  const nota = data.get("nota") || "-";

  if (!fecha) {
    bkInfo.textContent = "Elige una fecha.";
    bkInfo.className = "bkInfo bad";
    return;
  }

  const { extra, total, dep, rest } = calcTotals(base, dias);

  bkSendBtn.disabled = true;
  bkSendBtn.textContent = "Validando y guardando en Firebase...";

  try {
    const result = await createReservaAndBlockDays({
      plan,
      base,
      nombre,
      telefono,
      personas,
      fechaInicio: fecha,
      dias,
      nota,
      total,
      dep,
      rest,
    });

    bkInfo.textContent = "✅ Reserva registrada. Abriendo WhatsApp...";
    bkInfo.className = "bkInfo ok";

    const text =
      `Reserva de Quinta\n\n` +
      `Plan: ${plan}\n` +
      `Fecha inicio: ${fecha}\n` +
      `Días: ${dias} (extra: ${money(extra)})\n` +
      `Fecha fin: ${result.fechaFin}\n` +
      `Personas: ${personas}\n\n` +
      `Nombre: ${nombre}\n` +
      `WhatsApp: ${telefono}\n` +
      `Comentario: ${nota}\n\n` +
      `Total: ${money(total)}\n` +
      `Reserva 50%: ${money(dep)}\n` +
      `Restante 50%: ${money(rest)}\n\n` +
      `ID Reserva: ${result.reservaId}`;

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");

    selectedYMD = fecha;
    await loadMonthBusyAndRender();
    closeBookingModal();
  } catch (err) {
    console.error(err);
    if (String(err?.message || "").includes("FECHA_OCUPADA")) {
      bkInfo.textContent = "⛔ Esa fecha (o alguno de los días) ya está ocupado.";
    } else {
      bkInfo.textContent = "⛔ No se pudo guardar. Revisa reglas de Firestore o conexión.";
    }
    bkInfo.className = "bkInfo bad";
    await loadMonthBusyAndRender();
  } finally {
    bkSendBtn.disabled = false;
    bkSendBtn.textContent = "Reservar y enviar por WhatsApp";
  }
});

await loadMonthBusyAndRender();
