const express = require('express');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname)));

const pool = process.env.DATABASE_URL
    ? new Pool({
          connectionString: process.env.DATABASE_URL,
          ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false }
      })
    : null;

async function initDB() {
    if (!pool) {
        console.log('ℹ️ DATABASE_URL no configurada: ejecutando con persistencia local en cliente.');
        return;
    }
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS respuestas_encuesta_google_forms (
                id SERIAL PRIMARY KEY,
                deposito_id VARCHAR(32) NOT NULL,
                respondiente_rol VARCHAR(80),
                distancia_km NUMERIC(6,2),
                empleo_estimado_personas INTEGER DEFAULT 45,
                sev_vapores SMALLINT,
                prob_vapores SMALLINT,
                just_vapores TEXT,
                sev_electrico SMALLINT,
                prob_electrico SMALLINT,
                just_electrico TEXT,
                just_empleo TEXT,
                sev_mp10 SMALLINT,
                prob_mp10 SMALLINT,
                just_mp10 TEXT,
                sev_ruido SMALLINT,
                prob_ruido SMALLINT,
                just_ruido TEXT,
                sev_hidrico SMALLINT,
                prob_hidrico SMALLINT,
                just_hidrico TEXT,
                recibido_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);
        console.log('✅ PostgreSQL conectado y tabla de encuestas verificada.');
    } catch (err) {
        console.error('⚠️ Error inicializando PostgreSQL:', err.message);
    }
}

app.post('/api/encuesta/google-forms', async (req, res) => {
    const data = req.body || {};
    const depositoId = String(data.deposito_id || 'REL-001').trim();

    if (pool) {
        try {
            await pool.query(
                `INSERT INTO respuestas_encuesta_google_forms (
                    deposito_id, respondiente_rol, distancia_km, empleo_estimado_personas,
                    sev_vapores, prob_vapores, just_vapores,
                    sev_electrico, prob_electrico, just_electrico, just_empleo,
                    sev_mp10, prob_mp10, just_mp10,
                    sev_ruido, prob_ruido, just_ruido,
                    sev_hidrico, prob_hidrico, just_hidrico
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
                [
                    depositoId,
                    data.respondiente_rol || 'Google Forms',
                    data.distancia_km ?? 8,
                    data.empleo_estimado_personas ?? 45,
                    data.sev_vapores ?? 2,
                    data.prob_vapores ?? 2,
                    data.just_vapores || 'Evaluación base',
                    data.sev_electrico ?? 3,
                    data.prob_electrico ?? 2,
                    data.just_electrico || 'Evaluación base',
                    data.just_empleo || 'Aporte laboral local',
                    data.sev_mp10 ?? 3,
                    data.prob_mp10 ?? 3,
                    data.just_mp10 || 'Evaluación base',
                    data.sev_ruido ?? 2,
                    data.prob_ruido ?? 2,
                    data.just_ruido || 'Evaluación base',
                    data.sev_hidrico ?? 3,
                    data.prob_hidrico ?? 2,
                    data.just_hidrico || 'Evaluación base'
                ]
            );
        } catch (err) {
            console.error('Error guardando encuesta en PostgreSQL:', err.message);
            return res.status(500).json({ ok: false, error: err.message });
        }
    }

    res.status(200).json({ ok: true, deposito_id: depositoId });
});

app.get('/api/encuesta/:depositoId', async (req, res) => {
    if (!pool) return res.json({ consolidado: null });
    const depositoId = req.params.depositoId;

    try {
        const aggResult = await pool.query(
            `SELECT
                COUNT(*)::int AS total_encuestas,
                ROUND(AVG(distancia_km)::numeric, 1) AS distancia_km,
                ROUND(AVG(empleo_estimado_personas))::int AS empleo_estimado_personas,
                ROUND(AVG(sev_vapores)::numeric, 2) AS sev_vapores,
                ROUND(AVG(prob_vapores)::numeric, 2) AS prob_vapores,
                ROUND(AVG(sev_electrico)::numeric, 2) AS sev_electrico,
                ROUND(AVG(prob_electrico)::numeric, 2) AS prob_electrico,
                ROUND(AVG(sev_mp10)::numeric, 2) AS sev_mp10,
                ROUND(AVG(prob_mp10)::numeric, 2) AS prob_mp10,
                ROUND(AVG(sev_ruido)::numeric, 2) AS sev_ruido,
                ROUND(AVG(prob_ruido)::numeric, 2) AS prob_ruido,
                ROUND(AVG(sev_hidrico)::numeric, 2) AS sev_hidrico,
                ROUND(AVG(prob_hidrico)::numeric, 2) AS prob_hidrico
             FROM respuestas_encuesta_google_forms
             WHERE UPPER(TRIM(deposito_id)) = UPPER(TRIM($1))`,
            [depositoId]
        );

        const stats = aggResult.rows[0];
        if (!stats || stats.total_encuestas === 0) {
            return res.json({ consolidado: null });
        }

        const detalleResult = await pool.query(
            `SELECT respondiente_rol, just_vapores, just_electrico, just_empleo,
                    just_mp10, just_ruido, just_hidrico, recibido_en
             FROM respuestas_encuesta_google_forms
             WHERE UPPER(TRIM(deposito_id)) = UPPER(TRIM($1))
             ORDER BY recibido_en DESC
             LIMIT 5`,
            [depositoId]
        );

        const resumirJustificaciones = (campo) => {
            const textos = detalleResult.rows
                .map(r => (r[campo] ? `[${r.respondiente_rol || 'Encuestado'}]: ${String(r[campo]).trim()}` : null))
                .filter(Boolean);
            return textos.length > 0 ? textos.slice(0, 3).join(' | ') : 'Promedio calculado desde encuestas.';
        };

        res.json({
            consolidado: {
                total_encuestas: stats.total_encuestas,
                distancia_km: parseFloat(stats.distancia_km),
                empleo_estimado_personas: stats.empleo_estimado_personas,
                sev_vapores: parseFloat(stats.sev_vapores),
                prob_vapores: parseFloat(stats.prob_vapores),
                just_vapores: resumirJustificaciones('just_vapores'),
                sev_electrico: parseFloat(stats.sev_electrico),
                prob_electrico: parseFloat(stats.prob_electrico),
                just_electrico: resumirJustificaciones('just_electrico'),
                just_empleo: resumirJustificaciones('just_empleo'),
                sev_mp10: parseFloat(stats.sev_mp10),
                prob_mp10: parseFloat(stats.prob_mp10),
                just_mp10: resumirJustificaciones('just_mp10'),
                sev_ruido: parseFloat(stats.sev_ruido),
                prob_ruido: parseFloat(stats.prob_ruido),
                just_ruido: resumirJustificaciones('just_ruido'),
                sev_hidrico: parseFloat(stats.sev_hidrico),
                prob_hidrico: parseFloat(stats.prob_hidrico),
                just_hidrico: resumirJustificaciones('just_hidrico'),
                muestra_reciente: detalleResult.rows
            }
        });
    } catch (err) {
        console.error('Error consolidando encuestas:', err.message);
        res.status(500).json({ error: err.message });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

initDB().then(() => {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`🚀 Servidor BioElectroTor corriendo en puerto ${PORT}`);
    });
});