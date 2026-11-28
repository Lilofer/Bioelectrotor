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
    const depositoId = data.deposito_id || 'REL-001';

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
                    data.distancia_km || 8,
                    data.empleo_estimado_personas || 45,
                    data.sev_vapores || 2,
                    data.prob_vapores || 2,
                    data.just_vapores || 'Evaluación base',
                    data.sev_electrico || 3,
                    data.prob_electrico || 2,
                    data.just_electrico || 'Evaluación base',
                    data.just_empleo || 'Aporte laboral local',
                    data.sev_mp10 || 3,
                    data.prob_mp10 || 3,
                    data.just_mp10 || 'Evaluación base',
                    data.sev_ruido || 2,
                    data.prob_ruido || 2,
                    data.just_ruido || 'Evaluación base',
                    data.sev_hidrico || 3,
                    data.prob_hidrico || 2,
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
    if (!pool) return res.json({ registro: null });
    try {
        const result = await pool.query(
            `SELECT * FROM respuestas_encuesta_google_forms
             WHERE UPPER(deposito_id) = UPPER($1)
             ORDER BY recibido_en DESC LIMIT 1`,
            [req.params.depositoId]
        );
        res.json({ registro: result.rows[0] || null });
    } catch (err) {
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