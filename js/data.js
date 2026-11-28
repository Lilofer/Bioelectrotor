const STORAGE_KEY = 'bioelectrotor_relaves_db';
const EMISIONES_FACTOR = { red: 0.45, solar: 0.05, hibrida: 0.22 };

function crearCriteriosSocialesBase(distanciaKm = 8, empleos = 45) {
    return [
        {
            grupo: "Trabajadores",
            aspecto: "Exposición a vapores y aerosoles ácidos",
            esPositivo: false,
            severidad: 2,
            prob: 2,
            justificacionSeveridad: "S=2: Posible irritación respiratoria o de mucosas si falla extracción local; controlable con EPP y ventilación.",
            mitigacion: "Uso obligatorio de EPP respiratorio y extracción forzada.",
            responsable: "Prevencionista de Riesgos"
        },
        {
            grupo: "Trabajadores",
            aspecto: "Accidentabilidad física y exposición a corriente eléctrica",
            esPositivo: false,
            severidad: 3,
            prob: 2,
            justificacionSeveridad: "S=3: Operación con celdas polarizadas y conexiones eléctricas conlleva riesgo de descarga o contacto físico relevante sin bloqueo/LOTO.",
            mitigacion: "Protocolos LOTO, aislamiento de celdas, corte diferencial y capacitación eléctrica.",
            responsable: "Prevencionista de Riesgos"
        },
        {
            grupo: "Trabajadores",
            aspecto: `Generación de empleo local (${empleos} puestos est.)`,
            esPositivo: true,
            severidad: empleos >= 60 ? 1 : (empleos >= 30 ? 2 : 3),
            prob: 3,
            justificacionSeveridad: `Criterio positivo (${empleos} empleos est.): mayor empleo local reduce brecha laboral y fortalece el vínculo con el entorno.`,
            mitigacion: "Programas de contratación local, capacitación técnica y proveedores locales.",
            responsable: "RR.HH. y Relacionamiento"
        },
        {
            grupo: "Comunidad Local",
            aspecto: "Material Particulado (MP10) por polvo en suspensión",
            esPositivo: false,
            severidad: distanciaKm < 5 ? 4 : (distanciaKm <= 12 ? 3 : 2),
            prob: 3,
            justificacionSeveridad: `S=${distanciaKm < 5 ? 4 : (distanciaKm <= 12 ? 3 : 2)} por cercanía (${distanciaKm} km a comunidad): menor distancia eleva exposición a resuspensión eólica.`,
            mitigacion: "Supresión química de polvo, riego controlado y cobertura de taludes.",
            responsable: "Área de Operaciones"
        },
        {
            grupo: "Comunidad Local",
            aspecto: "Aceptabilidad comunitaria y ruido perimetral",
            esPositivo: false,
            severidad: distanciaKm < 5 ? 3 : 2,
            prob: 2,
            justificacionSeveridad: `S=${distanciaKm < 5 ? 3 : 2} por distancia (${distanciaKm} km) y eliminación de sopladores continuos: menor cercanía aumenta sensibilidad comunitaria.`,
            mitigacion: "Sin sopladores mecánicos ruidosos, monitoreo acústico y mesas de diálogo.",
            responsable: "Relacionamiento Comunitario"
        },
        {
            grupo: "Entorno Hídrico",
            aspecto: "Competencia y estrés hídrico en la cuenca local",
            esPositivo: false,
            severidad: 3,
            prob: 3,
            justificacionSeveridad: "S=3: Captación de agua fresca en cuencas con estrés hídrico puede presionar disponibilidad si la recirculación es baja.",
            mitigacion: "Maximización de recirculación de agua (>85%) y balance hídrico cerrado.",
            responsable: "Ingeniería de Procesos"
        }
    ];
}

const INITIAL_RELAVES_DATA = [
    {
        id: "REL-001",
        nombre: "Relave El Mauro",
        region: "Coquimbo",
        estado: "Activo",
        tipologia: "Tranque",
        riesgoEstructural: "Bajo",
        tonelajeMt: 1700.0,
        solidosPercent: 68.5,
        densidadPulpa: 1.72,
        ph: 7.8,
        leyCu: 0.28,
        leyFe: 14.2,
        leyAu: 0.12,
        baseEnergia: 15.4,
        distanciaComunidadKm: 6.5,
        empleosEstimados: 60,
        comunidades: "Caimanes, Los Vilos",
        riesgosSociales: crearCriteriosSocialesBase(6.5, 60)
    },
    {
        id: "REL-002",
        nombre: "Relave Ovejería",
        region: "Valparaíso",
        estado: "Activo",
        tipologia: "Embalse",
        riesgoEstructural: "Medio",
        tonelajeMt: 850.0,
        solidosPercent: 62.0,
        densidadPulpa: 1.61,
        ph: 8.1,
        leyCu: 0.22,
        leyFe: 11.5,
        leyAu: 0.08,
        baseEnergia: 13.8,
        distanciaComunidadKm: 4.2,
        empleosEstimados: 35,
        comunidades: "Huechún, Tiltil",
        riesgosSociales: crearCriteriosSocialesBase(4.2, 35)
    },
    {
        id: "REL-003",
        nombre: "Relave Talabre",
        region: "Antofagasta",
        estado: "Activo",
        tipologia: "Tranque",
        riesgoEstructural: "Bajo",
        tonelajeMt: 2100.0,
        solidosPercent: 70.0,
        densidadPulpa: 1.78,
        ph: 7.5,
        leyCu: 0.35,
        leyFe: 16.8,
        leyAu: 0.15,
        baseEnergia: 17.2,
        distanciaComunidadKm: 11.0,
        empleosEstimados: 75,
        comunidades: "Calama, Chiu Chiu",
        riesgosSociales: crearCriteriosSocialesBase(11.0, 75)
    },
    {
        id: "REL-004",
        nombre: "Relave Cauquenes",
        region: "O'Higgins",
        estado: "Inactivo",
        tipologia: "Filtrado",
        riesgoEstructural: "Alto",
        tonelajeMt: 320.0,
        solidosPercent: 58.0,
        densidadPulpa: 1.55,
        ph: 6.9,
        leyCu: 0.19,
        leyFe: 9.8,
        leyAu: 0.05,
        baseEnergia: 11.5,
        distanciaComunidadKm: 9.0,
        empleosEstimados: 20,
        comunidades: "Rancagua, Requínoa",
        riesgosSociales: crearCriteriosSocialesBase(9.0, 20)
    }
];

let relavesData = [];
let currentRelave = null;