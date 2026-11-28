document.addEventListener('DOMContentLoaded', () => {
    initCharts();
    loadPersistedData();
    setupEventListeners();
    sincronizarDistanciaYDashboard();
});

function loadPersistedData() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            relavesData = JSON.parse(saved);
        } catch (e) {
            console.error("Error al cargar localStorage:", e);
            relavesData = [...INITIAL_RELAVES_DATA];
        }
    } else {
        relavesData = [...INITIAL_RELAVES_DATA];
    }
    saveToStorage();
    populateSelect();
}

function saveToStorage() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(relavesData));
}

function resetStorage() {
    if (confirm("¿Deseas restablecer la base de datos a los valores base de SERNAGEOMIN?")) {
        localStorage.removeItem(STORAGE_KEY);
        currentRelave = null;
        loadPersistedData();
        sincronizarDistanciaYDashboard();
    }
}

function deleteRelave(id) {
    const target = relavesData.find(r => r.id === id);
    if (!target) return;

    if (!confirm(`¿Estás seguro de eliminar el depósito "${target.nombre}" (${target.id})?`)) {
        return;
    }

    relavesData = relavesData.filter(r => r.id !== id);
    saveToStorage();

    if (currentRelave && currentRelave.id === id) {
        currentRelave = relavesData.length > 0 ? relavesData[0] : null;
    }

    populateSelect();
    sincronizarDistanciaYDashboard();
}

function normalizarIdRelave(valor) {
    return String(valor || '').trim().toUpperCase();
}

function buscarRelavePorId(id) {
    const idNorm = normalizarIdRelave(id);
    if (!idNorm) return null;
    return relavesData.find(r => normalizarIdRelave(r.id) === idNorm) || null;
}

function sugerirSiguienteIdRelave() {
    let maxNum = 0;
    relavesData.forEach(r => {
        const match = String(r.id || '').match(/(\d+)/);
        if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxNum) maxNum = num;
        }
    });
    return `REL-${String(maxNum + 1).padStart(3, '0')}`;
}

function validarIdRelaveEnTiempoReal() {
    const inputId = document.getElementById('add-id');
    const form = document.getElementById('form-nuevo-relave');
    if (!inputId || !form) return true;

    let avisoEl = document.getElementById('add-id-warning');
    if (!avisoEl) {
        avisoEl = document.createElement('p');
        avisoEl.id = 'add-id-warning';
        avisoEl.className = 'text-[11px] mt-1 hidden';
        inputId.insertAdjacentElement('afterend', avisoEl);
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const existente = buscarRelavePorId(inputId.value);

    if (existente) {
        inputId.classList.add('border-rose-500', 'focus:border-rose-500');
        inputId.classList.remove('border-slate-700', 'border-emerald-500');
        avisoEl.className = 'text-[11px] mt-1 text-rose-400 font-medium';
        avisoEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1"></i> Ya existe un relave con el ID <strong>${existente.id}</strong> (${existente.nombre}). Prueba con <strong>${sugerirSiguienteIdRelave()}</strong>.`;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
        }
        return false;
    }

    inputId.classList.remove('border-rose-500', 'focus:border-rose-500');
    if (normalizarIdRelave(inputId.value) !== '') {
        inputId.classList.add('border-emerald-500');
    } else {
        inputId.classList.remove('border-emerald-500');
    }

    avisoEl.className = 'text-[11px] mt-1 hidden';
    avisoEl.textContent = '';
    if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    }
    return true;
}

function populateSelect() {
    const select = document.getElementById('relave-select');
    const filterTipo = document.getElementById('filter-tipologia').value;
    const filterRiesgo = document.getElementById('filter-riesgo').value;

    select.innerHTML = '';

    const filtered = relavesData.filter(r => {
        const matchesTipo = (filterTipo === 'TODAS' || r.tipologia === filterTipo);
        const matchesRiesgo = (filterRiesgo === 'TODOS' || r.riesgoEstructural === filterRiesgo);
        return matchesTipo && matchesRiesgo;
    });

    document.getElementById('catastro-count').textContent = `Mostrando ${filtered.length} de ${relavesData.length} depósitos`;

    if (filtered.length === 0) {
        const opt = document.createElement('option');
        opt.textContent = "-- Sin relaves disponibles --";
        select.appendChild(opt);
        currentRelave = null;
        return;
    }

    filtered.forEach(item => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = `${item.nombre} [${item.tipologia || 'Tranque'}] - ${item.region}`;
        select.appendChild(option);
    });

    if (!currentRelave || !filtered.some(r => r.id === currentRelave.id)) {
        currentRelave = filtered[0];
    }
    select.value = currentRelave.id;
}

function sincronizarDistanciaYDashboard() {
    if (currentRelave) {
        const dist = currentRelave.distanciaComunidadKm ?? 8.0;
        const sliderDist = document.getElementById('slider-distancia');
        const valDist = document.getElementById('val-distancia');
        if (sliderDist) sliderDist.value = dist;
        if (valDist) valDist.textContent = `${Number(dist).toFixed(1)} km`;
        cargarEncuestaDesdeBD(currentRelave.id);
    }
    updateDashboard();
}

async function cargarEncuestaDesdeBD(depositoId) {
    const statusEl = document.getElementById('encuesta-bd-status');
    try {
        const resp = await fetch(`/api/encuesta/${encodeURIComponent(depositoId)}`);
        if (!resp.ok) return;
        const data = await resp.json();

        if (!data.consolidado || !currentRelave) {
            currentRelave.totalEncuestas = 0;
            if (statusEl) {
                statusEl.className = "text-[11px] text-amber-300 bg-amber-950/60 border border-amber-800/60 px-2.5 py-1 rounded";
                statusEl.textContent = "Sin respuestas de Google Forms en BD (usando base del modelo).";
            }
            return;
        }

        const c = data.consolidado;
        const total = c.total_encuestas;

        if (!isNaN(c.distancia_km)) {
            currentRelave.distanciaComunidadKm = c.distancia_km;
            const sliderDist = document.getElementById('slider-distancia');
            const valDist = document.getElementById('val-distancia');
            if (sliderDist) sliderDist.value = c.distancia_km;
            if (valDist) valDist.textContent = `${c.distancia_km.toFixed(1)} km`;
        }

        if (!isNaN(c.empleo_estimado_personas)) {
            currentRelave.empleosEstimados = c.empleo_estimado_personas;
        }

        currentRelave.totalEncuestas = total;
        currentRelave.riesgosSociales = [
            {
                grupo: "Trabajadores",
                aspecto: "Exposición a vapores y aerosoles ácidos",
                esPositivo: false,
                severidad: c.sev_vapores || 2,
                prob: c.prob_vapores || 2,
                justificacionSeveridad: c.just_vapores,
                mitigacion: "Uso obligatorio de EPP respiratorio y extracción forzada.",
                responsable: "Prevencionista de Riesgos"
            },
            {
                grupo: "Trabajadores",
                aspecto: "Accidentabilidad física y exposición a corriente eléctrica",
                esPositivo: false,
                severidad: c.sev_electrico || 3,
                prob: c.prob_electrico || 2,
                justificacionSeveridad: c.just_electrico,
                mitigacion: "Protocolos LOTO, aislamiento de celdas y corte diferencial.",
                responsable: "Prevencionista de Riesgos"
            },
            {
                grupo: "Trabajadores",
                aspecto: `Generación de empleo local (${currentRelave.empleosEstimados} puestos prom.)`,
                esPositivo: true,
                severidad: currentRelave.empleosEstimados >= 60 ? 1 : (currentRelave.empleosEstimados >= 30 ? 2 : 3),
                prob: 3,
                justificacionSeveridad: c.just_empleo,
                mitigacion: "Programas de contratación local y capacitación técnica.",
                responsable: "RR.HH. y Relacionamiento"
            },
            {
                grupo: "Comunidad Local",
                aspecto: "Material Particulado (MP10) por polvo en suspensión",
                esPositivo: false,
                severidad: c.sev_mp10 || 3,
                prob: c.prob_mp10 || 3,
                justificacionSeveridad: c.just_mp10,
                mitigacion: "Supresión química de polvo y riego controlado.",
                responsable: "Área de Operaciones"
            },
            {
                grupo: "Comunidad Local",
                aspecto: "Aceptabilidad comunitaria y ruido perimetral",
                esPositivo: false,
                severidad: c.sev_ruido || 2,
                prob: c.prob_ruido || 2,
                justificacionSeveridad: c.just_ruido,
                mitigacion: "Sin sopladores mecánicos ruidosos y mesas de diálogo.",
                responsable: "Relacionamiento Comunitario"
            },
            {
                grupo: "Entorno Hídrico",
                aspecto: "Competencia y estrés hídrico en la cuenca local",
                esPositivo: false,
                severidad: c.sev_hidrico || 3,
                prob: c.prob_hidrico || 2,
                justificacionSeveridad: c.just_hidrico,
                mitigacion: "Maximización de recirculación de agua (>85%).",
                responsable: "Ingeniería de Procesos"
            }
        ];

        saveToStorage();
        if (statusEl) {
            statusEl.className = "text-[11px] text-emerald-300 bg-emerald-950/70 border border-emerald-700/70 px-2.5 py-1 rounded font-medium";
            statusEl.innerHTML = `<i class="fa-solid fa-users mr-1"></i> Matriz consolidada desde <strong>${total}</strong> ${total === 1 ? 'encuesta' : 'encuestas'} en PostgreSQL`;
        }
        updateDashboard();
    } catch (_) {
        // Mantiene respaldo local si no hay red
    }
}

function setupEventListeners() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tab-btn').forEach(b => {
                b.classList.remove('active', 'text-cyan-400', 'border-cyan-400');
                b.classList.add('text-slate-400', 'border-transparent');
            });
            document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));

            const targetBtn = e.currentTarget;
            targetBtn.classList.add('active', 'text-cyan-400', 'border-cyan-400');
            targetBtn.classList.remove('text-slate-400', 'border-transparent');

            const tabId = targetBtn.getAttribute('data-tab');
            document.getElementById(tabId).classList.remove('hidden');

            if (tabId === 'tab-riesgos') {
                renderMatrizSocial();
            }
        });
    });

    document.getElementById('relave-select').addEventListener('change', (e) => {
        currentRelave = relavesData.find(r => r.id === e.target.value);
        sincronizarDistanciaYDashboard();
    });

    const btnDeleteSelected = document.getElementById('btn-delete-selected');
    if (btnDeleteSelected) {
        btnDeleteSelected.addEventListener('click', () => {
            if (currentRelave) {
                deleteRelave(currentRelave.id);
            } else {
                alert("No hay ningún depósito seleccionado para eliminar.");
            }
        });
    }

    document.getElementById('filter-tipologia').addEventListener('change', () => {
        populateSelect();
        sincronizarDistanciaYDashboard();
    });

    document.getElementById('filter-riesgo').addEventListener('change', () => {
        populateSelect();
        sincronizarDistanciaYDashboard();
    });

    document.getElementById('btn-reset-storage').addEventListener('click', resetStorage);

    const sliders = ['conductividad', 'eh', 'corriente', 'agua', 'distancia'];
    sliders.forEach(id => {
        const el = document.getElementById(`slider-${id}`);
        if (el) {
            el.addEventListener('input', (e) => {
                let suffix = '';
                if (id === 'conductividad') suffix = ' mS/cm';
                if (id === 'eh') suffix = ' mV';
                if (id === 'corriente') suffix = ' A/m²';
                if (id === 'agua') suffix = '%';
                if (id === 'distancia') suffix = ' km';

                document.getElementById(`val-${id}`).textContent = `${e.target.value}${suffix}`;
                if (id === 'distancia' && currentRelave) {
                    currentRelave.distanciaComunidadKm = parseFloat(e.target.value);
                }
                updateDashboard();
            });
        }
    });

    document.getElementById('select-energia').addEventListener('change', updateDashboard);

    const modal = document.getElementById('modal-agregar');
    const openModalBtn = document.getElementById('btn-open-modal');
    const closeModalBtn = document.getElementById('btn-close-modal');
    const cancelModalBtn = document.getElementById('btn-cancel-modal');

    if (openModalBtn) {
        openModalBtn.addEventListener('click', () => {
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            const inputId = document.getElementById('add-id');
            if (inputId && !inputId.value.trim()) {
                inputId.placeholder = `Ej: ${sugerirSiguienteIdRelave()}`;
            }
            validarIdRelaveEnTiempoReal();
        });
    }

    const inputAddId = document.getElementById('add-id');
    if (inputAddId) {
        inputAddId.addEventListener('input', validarIdRelaveEnTiempoReal);
    }

    const closeModal = () => {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    };

    if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
    if (cancelModalBtn) cancelModalBtn.addEventListener('click', closeModal);

    document.getElementById('form-nuevo-relave').addEventListener('submit', (e) => {
        e.preventDefault();

        if (!validarIdRelaveEnTiempoReal()) {
            document.getElementById('add-id').focus();
            return;
        }

        const idLimpio = normalizarIdRelave(document.getElementById('add-id').value);
        const distanciaKm = parseFloat(document.getElementById('add-distancia').value) || 8.0;
        const empleos = parseInt(document.getElementById('add-empleos').value, 10) || 45;

        const nuevoRelave = {
            id: idLimpio,
            nombre: document.getElementById('add-nombre').value.trim(),
            region: document.getElementById('add-region').value,
            estado: "Activo",
            tipologia: document.getElementById('add-tipologia').value,
            riesgoEstructural: document.getElementById('add-riesgo').value,
            tonelajeMt: parseFloat(document.getElementById('add-tonelaje').value),
            solidosPercent: parseFloat(document.getElementById('add-solidos').value),
            densidadPulpa: parseFloat(document.getElementById('add-densidad').value),
            ph: 7.5,
            leyCu: parseFloat(document.getElementById('add-ley-cu').value),
            leyFe: parseFloat(document.getElementById('add-ley-fe').value),
            leyAu: parseFloat(document.getElementById('add-ley-au').value),
            baseEnergia: parseFloat(document.getElementById('add-energia').value),
            distanciaComunidadKm: distanciaKm,
            empleosEstimados: empleos,
            comunidades: document.getElementById('add-comunidades').value,
            riesgosSociales: crearCriteriosSocialesBase(distanciaKm, empleos)
        };

        relavesData.push(nuevoRelave);
        saveToStorage();
        populateSelect();
        currentRelave = nuevoRelave;
        document.getElementById('relave-select').value = nuevoRelave.id;

        sincronizarDistanciaYDashboard();
        closeModal();
        e.target.reset();
        validarIdRelaveEnTiempoReal();
    });

    document.getElementById('input-excel-sernageomin').addEventListener('change', importSernageominExcel);
    document.getElementById('btn-export-excel').addEventListener('click', exportMultiSheetExcel);
    document.getElementById('btn-export-pdf').addEventListener('click', generatePDFReport);
}

function updateDashboard() {
    const tipoEnergia = document.getElementById('select-energia').value;

    if (!currentRelave) {
        document.getElementById('kpi-energia').innerHTML = `0.0 <span class="text-xs text-slate-400 font-normal">kWh/t</span>`;
        document.getElementById('kpi-agua').innerHTML = `0.00 <span class="text-xs text-slate-400 font-normal">m³/t</span>`;
        document.getElementById('kpi-co2').innerHTML = `0.0 <span class="text-xs text-slate-400 font-normal">kg/t</span>`;
        document.getElementById('kpi-ahorro').innerHTML = `0%`;
        document.getElementById('badge-region').textContent = `Sin selección`;
        ['m-estado', 'm-tonelaje', 'm-solidos', 'm-densidad', 'm-ph', 'm-leyes'].forEach(id => {
            document.getElementById(id).textContent = '-';
        });
        document.getElementById('tabla-matriz-social-body').innerHTML = '';
        document.getElementById('tabla-comparacion-body').innerHTML = '';
        renderTable(tipoEnergia);
        return;
    }

    const conductividad = parseFloat(document.getElementById('slider-conductividad').value);
    const eh = parseFloat(document.getElementById('slider-eh').value);
    const densidadJ = parseFloat(document.getElementById('slider-corriente').value);
    const recircAgua = parseFloat(document.getElementById('slider-agua').value);

    const vTermodinamico = 1.8 + (eh / 1000) * 0.5;
    const sobrepotencialOhmico = (densidadJ / (conductividad * 10));
    const voltajeCelda = (vTermodinamico + sobrepotencialOhmico).toFixed(2);

    const masaMolarCarbon = 12.011;
    const faraday = 96485;
    const fEfectividad = 0.85;
    const desgasteCarbonKg = ((densidadJ * masaMolarCarbon * 3600 * 5) / (4 * faraday * 1000 * fEfectividad)).toFixed(2);

    const consumoEnergiaTotal = (currentRelave.baseEnergia * (voltajeCelda / 2.2) * (1 + (100 - recircAgua) / 250)).toFixed(1);
    const consumoAguaFresca = ((1 - (recircAgua / 100)) * 0.85).toFixed(2);
    const emisionesCO2 = (consumoEnergiaTotal * EMISIONES_FACTOR[tipoEnergia]).toFixed(1);

    const energiaConvencional = (currentRelave.baseEnergia * 1.45).toFixed(1);
    const aguaConvencional = 0.65;
    const co2Convencional = (energiaConvencional * 0.45).toFixed(1);

    const diffEnergia = ((consumoEnergiaTotal - energiaConvencional) / energiaConvencional) * 100;
    const diffAgua = ((consumoAguaFresca - aguaConvencional) / aguaConvencional) * 100;
    const diffCO2 = ((emisionesCO2 - co2Convencional) / co2Convencional) * 100;

    const desempenoGlobal = Math.abs((diffEnergia + diffAgua + diffCO2) / 3).toFixed(0);

    document.getElementById('kpi-energia').innerHTML = `${consumoEnergiaTotal} <span class="text-xs text-slate-400 font-normal">kWh/t</span>`;
    document.getElementById('kpi-agua').innerHTML = `${consumoAguaFresca} <span class="text-xs text-slate-400 font-normal">m³/t</span>`;
    document.getElementById('kpi-co2').innerHTML = `${emisionesCO2} <span class="text-xs text-slate-400 font-normal">kg CO₂/t</span>`;
    document.getElementById('kpi-ahorro').innerHTML = `+${desempenoGlobal}% <span class="text-xs text-slate-400 font-normal">eficiencia global</span>`;

    document.getElementById('badge-region').textContent = `Región de ${currentRelave.region}`;
    document.getElementById('m-estado').textContent = `${currentRelave.estado} (${currentRelave.tipologia || 'Tranque'})`;
    document.getElementById('m-tonelaje').textContent = `${currentRelave.tonelajeMt} Mt`;
    document.getElementById('m-solidos').textContent = `${currentRelave.solidosPercent}%`;
    document.getElementById('m-densidad').textContent = `${currentRelave.densidadPulpa} t/m³`;
    document.getElementById('m-ph').textContent = currentRelave.ph;
    document.getElementById('m-leyes').textContent = `${currentRelave.leyCu}% Cu | ${currentRelave.leyFe}% Fe | ${currentRelave.leyAu} g/t Au`;

    document.getElementById('p-electrodo').textContent = `${desgasteCarbonKg} kg/t`;
    document.getElementById('p-voltaje').textContent = `${voltajeCelda} V`;
    document.getElementById('p-ef-agua').textContent = `${recircAgua}%`;

    document.getElementById('bar-electrodo').style.width = `${Math.min(desgasteCarbonKg * 25, 100)}%`;
    document.getElementById('bar-agua').style.width = `${recircAgua}%`;

    renderMatrizSocial();
    renderTablaComparativa(consumoEnergiaTotal, consumoAguaFresca, emisionesCO2);

    if (chartLeyes) {
        chartLeyes.data.datasets[0].data = [currentRelave.leyCu, currentRelave.leyFe, currentRelave.leyAu * 10];
        chartLeyes.update();
    }

    if (chartProcesos) {
        chartProcesos.data.datasets[0].data = [consumoEnergiaTotal, consumoAguaFresca * 10, emisionesCO2];
        chartProcesos.update();
    }

    renderTable(tipoEnergia);
}

function calcularMatrizDinamica() {
    if (!currentRelave || !currentRelave.riesgosSociales) {
        return { filas: [], valoresRadar: [0, 0, 0, 0, 0, 0] };
    }

    const recircAgua = parseFloat(document.getElementById('slider-agua').value) || 85;
    const densidadJ = parseFloat(document.getElementById('slider-corriente').value) || 120;
    const ehVal = parseFloat(document.getElementById('slider-eh').value) || 450;
    const tipoEnergia = document.getElementById('select-energia').value || 'red';
    const distanciaKm = parseFloat(document.getElementById('slider-distancia')?.value ?? currentRelave.distanciaComunidadKm ?? 8);

    const factorCercania = distanciaKm < 5 ? 1.25 : (distanciaKm <= 12 ? 1.0 : 0.8);

    const filas = currentRelave.riesgosSociales.map(item => {
        let sev = item.severidad;
        let prob = item.prob;
        let aspecto = item.aspecto;
        let mitigacion = item.mitigacion;
        let justificacion = item.justificacionSeveridad || "Evaluación semicuantitativa base.";

        if (item.aspecto.includes("vapores y aerosoles")) {
            if (densidadJ > 200 || ehVal > 600) {
                sev = Math.min(4, Number((item.severidad + 0.5).toFixed(1)));
                aspecto += " [Alta Exigencia Cinética]";
                mitigacion += " Reforzar extracción forzada y EPP avanzado.";
                justificacion += " Ajustado por alta densidad de corriente o Eh.";
            }
        } else if (item.aspecto.includes("corriente eléctrica")) {
            if (densidadJ > 180) {
                prob = Math.min(4, Number((item.prob + 0.5).toFixed(1)));
                aspecto += ` [J = ${densidadJ} A/m²]`;
                justificacion += ` Probabilidad ajustada por densidad de corriente (${densidadJ} A/m²).`;
            }
        } else if (item.aspecto.includes("empleo local")) {
            const empleos = currentRelave.empleosEstimados || 45;
            sev = empleos >= 60 ? 1 : (empleos >= 30 ? 2 : 3);
            prob = 3;
            aspecto = `Generación de empleo local (${empleos} puestos prom.)`;
        } else if (item.aspecto.includes("MP10")) {
            sev = Math.min(4, Math.max(1, Number((item.severidad * (factorCercania >= 1.2 ? 1.1 : 0.95)).toFixed(1))));
            aspecto += ` [Distancia: ${distanciaKm} km]`;
            justificacion = `Distancia ${distanciaKm} km: ${justificacion}`;
        } else if (item.aspecto.includes("ruido perimetral")) {
            if (tipoEnergia === 'solar') {
                prob = Math.max(1, Number((item.prob - 0.5).toFixed(1)));
                aspecto += ` [Solar + ${distanciaKm} km]`;
            } else {
                prob = Math.min(4, Number((item.prob * factorCercania).toFixed(1)));
                aspecto += ` [${distanciaKm} km]`;
            }
            justificacion = `Distancia ${distanciaKm} km: ${justificacion}`;
        } else if (item.aspecto.includes("estrés hídrico")) {
            if (recircAgua >= 85) {
                prob = Math.max(1, Number((item.prob - 0.5).toFixed(1)));
                aspecto += ` [Recirculación ${recircAgua}%]`;
            }
        }

        const pis = Number((sev * prob).toFixed(1));
        return {
            ...item,
            aspecto,
            mitigacion,
            justificacion,
            sev,
            prob,
            pis
        };
    });

    const valoresRadar = filas.map(f => Math.min(16, f.pis));
    return { filas, valoresRadar };
}

function renderMatrizSocial() {
    const tbody = document.getElementById('tabla-matriz-social-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    const { filas, valoresRadar } = calcularMatrizDinamica();

    filas.forEach(item => {
        let badgeClass = "bg-emerald-950 text-emerald-300 border-emerald-800";
        let textoRiesgo = "Bajo";
        if (item.pis >= 6 && item.pis <= 9) {
            badgeClass = "bg-amber-950 text-amber-300 border-amber-800";
            textoRiesgo = "Medio";
        } else if (item.pis > 9) {
            badgeClass = "bg-rose-950 text-rose-300 border-rose-800";
            textoRiesgo = "Alto";
        }

        const etiquetaPositiva = item.esPositivo
            ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700 text-[10px]">Positivo</span>`
            : '';

        const sevFormateada = Number.isInteger(item.sev) ? item.sev : item.sev.toFixed(1);
        const probFormateada = Number.isInteger(item.prob) ? item.prob : item.prob.toFixed(1);

        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-800/40 transition";
        tr.innerHTML = `
            <td class="p-2.5 font-semibold text-cyan-400">${item.grupo}</td>
            <td class="p-2.5 text-slate-200">${item.aspecto}${etiquetaPositiva}</td>
            <td class="p-2.5 text-center font-mono">
                <div class="font-bold text-white">${sevFormateada}</div>
                <div class="text-[10px] text-slate-400 font-sans text-left mt-0.5 max-w-[240px]">${item.justificacion}</div>
            </td>
            <td class="p-2.5 text-center font-mono">${probFormateada}</td>
            <td class="p-2.5 text-center font-bold">
                <span class="px-2 py-0.5 rounded border text-[10px] ${badgeClass}">${item.pis.toFixed(1)} (${textoRiesgo})</span>
            </td>
            <td class="p-2.5 text-slate-300">${item.mitigacion}</td>
            <td class="p-2.5 text-slate-400 text-[11px]">${item.responsable}</td>
        `;
        tbody.appendChild(tr);
    });

    if (chartRadar && valoresRadar.length === 6) {
        chartRadar.data.datasets[0].data = valoresRadar;
        chartRadar.update();
    }
}

function renderTablaComparativa(consumoEnergia, consumoAgua, emisionesCO) {
    if (!currentRelave) return;

    const tbody = document.getElementById('tabla-comparacion-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    const baseEnergiaConv = (currentRelave.baseEnergia * 1.45).toFixed(1);
    const baseAguaConv = 0.65;
    const baseCO2Conv = (baseEnergiaConv * 0.45).toFixed(1);

    const bioEnergia = parseFloat(consumoEnergia);
    const bioAgua = parseFloat(consumoAgua);
    const bioCO2 = parseFloat(emisionesCO);

    const diffEnergia = (((bioEnergia - baseEnergiaConv) / baseEnergiaConv) * 100).toFixed(1);
    const diffAgua = (((bioAgua - baseAguaConv) / baseAguaConv) * 100).toFixed(1);
    const diffCO2 = (((bioCO2 - baseCO2Conv) / baseCO2Conv) * 100).toFixed(1);

    const desempenoGlobal = Math.abs((parseFloat(diffEnergia) + parseFloat(diffAgua) + parseFloat(diffCO2)) / 3).toFixed(0);

    const badgeGlobal = document.getElementById('badge-global-rendimiento');
    if (badgeGlobal) {
        badgeGlobal.textContent = `Desempeño Global: +${desempenoGlobal}% Eficiencia Superior`;
    }

    const filasComparativas = [
        {
            metrica: "Consumo Energético Específico",
            convencional: `${baseEnergiaConv} kWh/t`,
            bio: `${bioEnergia} kWh/t`,
            diff: `${diffEnergia}%`,
            impacto: "Eliminación de etapas de molienda y sopladores mecánicos.",
            esMejora: bioEnergia < baseEnergiaConv
        },
        {
            metrica: "Consumo de Agua Fresca",
            convencional: `${baseAguaConv} m³/t`,
            bio: `${bioAgua} m³/t`,
            diff: `${diffAgua}%`,
            impacto: "Maximización de recirculación hídrica en pulpa.",
            esMejora: bioAgua < baseAguaConv
        },
        {
            metrica: "Emisiones de CO₂ Operacionales",
            convencional: `${baseCO2Conv} kg CO₂/t`,
            bio: `${bioCO2} kg CO₂/t`,
            diff: `${diffCO2}%`,
            impacto: "Uso de ERNC (Solar/Híbrida) y optimización eléctrica.",
            esMejora: bioCO2 < baseCO2Conv
        },
        {
            metrica: "Contaminación Acústica Perimetral",
            convencional: "Alto (Sopladores mecánicos)",
            bio: "Bajo (Sin sopladores)",
            diff: "Mitigado",
            impacto: "Cumplimiento con la normativa ambiental vigente.",
            esMejora: true
        },
        {
            metrica: "Riesgo Social y Aceptabilidad (PIS)",
            convencional: "Medio-Alto (Conflictos de cuenca)",
            bio: "Bajo-Controlado (Matriz S x P)",
            diff: "Optimizado",
            impacto: "Transparencia y menor presión sobre recursos hídricos.",
            esMejora: true
        }
    ];

    filasComparativas.forEach(row => {
        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-800/40 transition";
        tr.innerHTML = `
            <td class="p-2.5 font-semibold text-cyan-400">${row.metrica}</td>
            <td class="p-2.5 text-center font-mono text-slate-400">${row.convencional}</td>
            <td class="p-2.5 text-center font-mono text-white font-bold">${row.bio}</td>
            <td class="p-2.5 text-center font-mono font-bold ${row.esMejora ? 'text-emerald-400' : 'text-rose-400'}">${row.diff}</td>
            <td class="p-2.5 text-slate-300 text-[11px]">${row.impacto}</td>
        `;
        tbody.appendChild(tr);
    });
}

function renderTable(tipoEnergia) {
    const tbody = document.getElementById('tabla-catastro-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    relavesData.forEach(r => {
        const co2 = (r.baseEnergia * EMISIONES_FACTOR[tipoEnergia]).toFixed(1);
        const tr = document.createElement('tr');
        tr.className = (currentRelave && r.id === currentRelave.id) ? 'bg-cyan-950/40 border-l-2 border-cyan-400' : 'hover:bg-slate-800/40';
        tr.innerHTML = `
            <td class="p-2.5 font-mono text-cyan-400">${r.id}</td>
            <td class="p-2.5 font-semibold text-slate-200">${r.nombre}</td>
            <td class="p-2.5">${r.region}</td>
            <td class="p-2.5">${r.tipologia || 'Tranque'}</td>
            <td class="p-2.5"><span class="px-2 py-0.5 rounded text-[10px] ${r.riesgoEstructural === 'Alto' ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'bg-slate-700 text-slate-300'}">${r.riesgoEstructural || 'Bajo'}</span></td>
            <td class="p-2.5">${r.tonelajeMt}</td>
            <td class="p-2.5 font-bold">${r.leyCu}%</td>
            <td class="p-2.5 text-emerald-400">${co2}</td>
            <td class="p-2.5 text-center">
                <button onclick="deleteRelave('${r.id}')" title="Eliminar ${r.nombre}" class="text-rose-400 hover:text-rose-200 hover:bg-rose-950/60 p-1.5 rounded transition">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function importSernageominExcel(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
        try {
            const data = new Uint8Array(evt.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];

            const json = XLSX.utils.sheet_to_json(worksheet);

            if (json.length === 0) {
                alert("El archivo CSV/Excel subido no contiene registros válidos.");
                return;
            }

            const importedRelaves = json.map((row, idx) => {
                const dist = parseFloat(row['Distancia_Km'] || row['Distancia'] || 8.0);
                const emp = parseInt(row['Empleos'] || 45, 10);
                return {
                    id: normalizarIdRelave(row['ID'] || row['id'] || row['ID Catastro'] || `CSV-${idx + 100}`),
                    nombre: row['NOMBRE_INSTALACION'] || row['Nombre'] || row['Nombre Depósito'] || row['NOMBRE_FAENA'] || `Relave CSV ${idx+1}`,
                    region: row['REGION'] || row['Region'] || row['Región'] || "Metropolitana",
                    estado: "Activo",
                    tipologia: row['TIPO_DEPOSITO'] || row['Tipologia'] || row['Tipología'] || "Tranque",
                    riesgoEstructural: row['Riesgo'] || row['Riesgo Estructural'] || "Medio",
                    tonelajeMt: parseFloat(row['TONELAJE_ACTUAL'] || row['Tonelaje (Mt)'] || row['Ton'] || 150.0),
                    solidosPercent: parseFloat(row['Sólidos (%Cp)'] || row['solidos'] || 65.0),
                    densidadPulpa: parseFloat(row['Densidad'] || 1.65),
                    ph: parseFloat(row['pH'] || 7.5),
                    leyCu: parseFloat(row['Ley Cu (%)'] || row['leyCu'] || 0.25),
                    leyFe: parseFloat(row['Ley Fe (%)'] || row['leyFe'] || 12.0),
                    leyAu: parseFloat(row['Ley Au (g/t)'] || row['leyAu'] || 0.10),
                    baseEnergia: parseFloat(row['Energía Base'] || row['baseEnergia'] || 14.0),
                    distanciaComunidadKm: dist,
                    empleosEstimados: emp,
                    comunidades: row['Comunidades'] || "Comunidad Local Adyacente",
                    riesgosSociales: crearCriteriosSocialesBase(dist, emp)
                };
            });

            relavesData = importedRelaves;
            saveToStorage();
            populateSelect();
            if (relavesData.length > 0) {
                currentRelave = relavesData[0];
                document.getElementById('relave-select').value = currentRelave.id;
            }
            sincronizarDistanciaYDashboard();
            alert(`¡Importación CSV/Excel exitosa! Se cargaron ${importedRelaves.length} depósitos sincronizados.`);
        } catch (err) {
            console.error("Error al procesar archivo:", err);
            alert("No se pudo leer el archivo. Asegúrate de que tenga el formato correcto.");
        }
    };
    reader.readAsArrayBuffer(file);
}

function exportMultiSheetExcel() {
    const dataMinas = relavesData.map(r => ({
        "ID Catastro": r.id,
        "Nombre Depósito": r.nombre,
        "Región": r.region,
        "Tipología": r.tipologia || 'Tranque',
        "Distancia Comunidad (km)": r.distanciaComunidadKm ?? 8.0,
        "Empleos Estimados": r.empleosEstimados ?? 45,
        "Tonelaje (Mt)": r.tonelajeMt,
        "Sólidos (%Cp)": r.solidosPercent,
        "Densidad": r.densidadPulpa,
        "pH": r.ph,
        "Ley Cu (%)": r.leyCu
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(dataMinas), "1. Catastro Minas");
    XLSX.writeFile(workbook, `BioElectroTor_Informe_${new Date().toISOString().slice(0,10)}.xlsx`);
}

function generatePDFReport() {
    if (!currentRelave) return;

    const fechaHoy = new Date().toLocaleDateString('es-CL');
    const totalEncuestas = currentRelave.totalEncuestas || 0;
    const fuenteMatriz = totalEncuestas > 0
        ? `Consolidado de ${totalEncuestas} ${totalEncuestas === 1 ? 'encuesta' : 'encuestas'} en PostgreSQL vía Google Forms`
        : `Modelo base semicuantitativo (sin encuestas registradas en BD para ${currentRelave.id})`;

    const distanciaKm = parseFloat(document.getElementById('slider-distancia')?.value ?? currentRelave.distanciaComunidadKm ?? 8.0);
    const empleos = currentRelave.empleosEstimados ?? 45;
    const energiaTxt = document.getElementById('kpi-energia')?.textContent.trim() || '-';
    const aguaTxt = document.getElementById('kpi-agua')?.textContent.trim() || '-';
    const co2Txt = document.getElementById('kpi-co2')?.textContent.trim() || '-';

    const { filas } = calcularMatrizDinamica();

    const clasificarPIS = (pis, esPositivo) => {
        if (esPositivo) {
            return pis <= 3 ? 'Favorable / Alto Aporte' : (pis <= 6 ? 'Moderado / Aporte Parcial' : 'Bajo Aporte');
        }
        if (pis > 9) return 'Crítico / Alto (PIS > 9)';
        if (pis >= 6) return 'Moderado / Medio (6.0 - 9.0)';
        return 'Controlado / Bajo (< 6.0)';
    };

    const criticos = filas.filter(f => !f.esPositivo && f.pis > 9);
    const moderados = filas.filter(f => !f.esPositivo && f.pis >= 6 && f.pis <= 9);
    const positivos = filas.filter(f => f.esPositivo);

    const resumenCriticosTxt = criticos.length > 0
        ? criticos.map(c => `${c.aspecto} (PIS ${c.pis.toFixed(1)})`).join('; ')
        : 'Ningún criterio supera el umbral crítico (PIS > 9.0) bajo las condiciones actuales.';

    const resumenModeradosTxt = moderados.length > 0
        ? moderados.map(m => `${m.aspecto} (PIS ${m.pis.toFixed(1)})`).join('; ')
        : 'Sin criterios en franja media.';

    const resumenPositivosTxt = positivos.length > 0
        ? positivos.map(p => `${p.aspecto} — ${p.justificacion}`).join(' | ')
        : `Empleo local estimado: ${empleos} puestos.`;

    const detalleCriteriosHtml = filas.map(f => {
        const sevFmt = Number.isInteger(f.sev) ? f.sev : f.sev.toFixed(1);
        const probFmt = Number.isInteger(f.prob) ? f.prob : f.prob.toFixed(1);
        const estadoFmt = clasificarPIS(f.pis, f.esPositivo);

        return `
            <div style="border:1px solid #cbd5e1; border-radius:6px; padding:8px 10px; margin-bottom:8px; background:#f8fafc; page-break-inside:avoid;">
                <div style="font-size:11px; font-weight:700; color:#0f172a; margin-bottom:3px;">
                    [${f.grupo}] ${f.aspecto}
                </div>
                <div style="font-size:10px; color:#334155; margin-bottom:4px;">
                    <strong>Severidad (S):</strong> ${sevFmt} &nbsp;|&nbsp;
                    <strong>Probabilidad (P):</strong> ${probFmt} &nbsp;|&nbsp;
                    <strong>PIS (S×P):</strong> ${f.pis.toFixed(1)} &nbsp;|&nbsp;
                    <strong>Evaluación:</strong> ${estadoFmt} &nbsp;|&nbsp;
                    <strong>Responsable:</strong> ${f.responsable}
                </div>
                <div style="font-size:10px; color:#1e293b; margin-bottom:3px;">
                    <strong>Evidencia / Justificación registrada:</strong> ${f.justificacion}
                </div>
                <div style="font-size:10px; color:#0f766e;">
                    <strong>Control y mitigación:</strong> ${f.mitigacion}
                </div>
            </div>
        `;
    }).join('');

    document.getElementById('pdf-date').textContent = fechaHoy;
    document.getElementById('pdf-relave-nombre').textContent = `${currentRelave.nombre} (${currentRelave.id})`;
    document.getElementById('pdf-relave-region').textContent = `Región de ${currentRelave.region} — Comunidades: ${currentRelave.comunidades || 'No especificada'}`;
    document.getElementById('pdf-relave-tonelaje').textContent = `${currentRelave.tonelajeMt} Mt (${currentRelave.solidosPercent}% sólidos, densidad ${currentRelave.densidadPulpa} t/m³)`;
    document.getElementById('pdf-relave-tipo').textContent = `${currentRelave.tipologia || 'Tranque'} / Estado: ${currentRelave.estado} / Riesgo estructural: ${currentRelave.riesgoEstructural || 'N/D'}`;

    document.getElementById('pdf-minas-text').innerHTML = `
        El depósito <strong>${currentRelave.nombre}</strong> (ID: <strong>${currentRelave.id}</strong>) se ubica en la <strong>Región de ${currentRelave.region}</strong>, con una distancia efectiva a la comunidad de <strong>${distanciaKm.toFixed(1)} km</strong> y área de influencia declarada en <strong>${currentRelave.comunidades || 'entorno local'}</strong>.
        Cuenta con un inventario de <strong>${currentRelave.tonelajeMt} Mt</strong>, porcentaje de sólidos de <strong>${currentRelave.solidosPercent}%</strong>, densidad de pulpa de <strong>${currentRelave.densidadPulpa} t/m³</strong>, pH <strong>${currentRelave.ph}</strong> y leyes de <strong>${currentRelave.leyCu}% Cu</strong>, <strong>${currentRelave.leyFe}% Fe</strong> y <strong>${currentRelave.leyAu} g/t Au</strong>.
    `;

    document.getElementById('pdf-procesos-text').innerHTML = `
        En el escenario simulado actual, BioElectroTor proyecta un consumo energético específico de <strong>${energiaTxt}</strong>, un consumo de agua fresca de <strong>${aguaTxt}</strong> y emisiones operacionales de <strong>${co2Txt}</strong>.
        Estos indicadores se evalúan junto a la matriz social para contrastar el desempeño técnico-operativo frente a la exposición territorial y laboral.
    `;

    document.getElementById('pdf-social-text').innerHTML = `
        <p style="margin:0 0 6px 0;">
            <strong>Origen y respaldo de datos:</strong> ${fuenteMatriz}. Distancia promedio considerada: <strong>${distanciaKm.toFixed(1)} km</strong>; empleos locales estimados: <strong>${empleos} personas</strong>.
        </p>
        <p style="margin:0 0 6px 0;">
            <strong>Hallazgos críticos (PIS &gt; 9.0):</strong> ${resumenCriticosTxt}
        </p>
        <p style="margin:0 0 6px 0;">
            <strong>Hallazgos moderados (PIS 6.0 - 9.0):</strong> ${resumenModeradosTxt}
        </p>
        <p style="margin:0 0 8px 0;">
            <strong>Dimensión de valor compartido / empleo:</strong> ${resumenPositivosTxt}
        </p>
        <div style="margin-top:8px;">
            <div style="font-size:11px; font-weight:700; color:#0f172a; margin-bottom:5px;">
                Detalle analítico por criterio de la Matriz Social (PIS = Severidad × Probabilidad):
            </div>
            ${detalleCriteriosHtml}
        </div>
    `;

    const element = document.getElementById('pdf-report-template');
    element.classList.remove('hidden');
    const opt = {
        margin: 0.45,
        filename: `Informe_BioElectroTor_${currentRelave.id}_${new Date().toISOString().slice(0, 10)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] }
    };

    html2pdf().set(opt).from(element).save().then(() => {
        element.classList.add('hidden');
    });
}