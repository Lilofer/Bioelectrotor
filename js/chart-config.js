let chartLeyes = null;
let chartProcesos = null;
let chartRadar = null;

const ETIQUETAS_RADAR_PIS = [
    'Trabajadores: Vapores/Ácidos',
    'Trabajadores: Eléctrico/Accid.',
    'Trabajadores: Brecha Empleo (+)',
    'Impacto Comunidad MP10',
    'Impacto Comunidad Ruido',
    'Entorno Hídrico'
];

function initCharts() {
    const ctxLeyes = document.getElementById('chart-leyes').getContext('2d');
    chartLeyes = new Chart(ctxLeyes, {
        type: 'bar',
        data: {
            labels: ['Cu Soluble (%)', 'Fe (%)', 'Au (g/t x10)'],
            datasets: [{
                label: 'Contenido Metalúrgico',
                data: [0, 0, 0],
                backgroundColor: ['#06b6d4', '#f59e0b', '#10b981'],
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { color: '#334155' }, ticks: { color: '#94a3b8' } },
                x: { grid: { display: false }, ticks: { color: '#94a3b8' } }
            }
        }
    });

    const ctxProcesos = document.getElementById('chart-procesos').getContext('2d');
    chartProcesos = new Chart(ctxProcesos, {
        type: 'doughnut',
        data: {
            labels: ['Energía (kWh/t)', 'Consumo Agua (m³/t x10)', 'Emisión CO₂ (kg/t)'],
            datasets: [{
                data: [0, 0, 0],
                backgroundColor: ['#06b6d4', '#3b82f6', '#10b981'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: '#94a3b8', boxWidth: 12 } }
            }
        }
    });

    const ctxRadar = document.getElementById('chart-radar-riesgos').getContext('2d');
    chartRadar = new Chart(ctxRadar, {
        type: 'radar',
        data: {
            labels: ETIQUETAS_RADAR_PIS,
            datasets: [{
                label: 'Puntaje PIS (0-16)',
                data: [4, 6, 6, 9, 6, 9],
                backgroundColor: 'rgba(34, 211, 238, 0.22)',
                borderColor: '#22d3ee',
                pointBackgroundColor: '#22d3ee',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    angleLines: { color: '#334155' },
                    grid: { color: '#334155' },
                    pointLabels: { color: '#cbd5e1', font: { size: 10 } },
                    ticks: {
                        color: '#94a3b8',
                        backdropColor: 'transparent',
                        stepSize: 4
                    },
                    suggestedMin: 0,
                    suggestedMax: 16
                }
            },
            plugins: {
                legend: { labels: { color: '#cbd5e1', font: { size: 11 } } }
            }
        }
    });
}