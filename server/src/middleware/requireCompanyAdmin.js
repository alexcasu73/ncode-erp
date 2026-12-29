import { supabaseAdmin } from '../supabase/admin.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Consente la richiesta solo a un amministratore attivo dell'azienda indicata nel body.
 * L'utente viene ricavato dal token di sessione, mai dai dati inviati dal client.
 * @param {object} config
 * @param {import('pg').Pool} config.pool
 * @param {string} config.field - Campo del body che contiene l'ID azienda
 */
export function requireCompanyAdmin({ pool, field }) {
  return async (req, res, next) => {
    try {
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      if (!token) return res.status(401).json({ error: 'Unauthorized' });

      const { data, error } = await supabaseAdmin.auth.getUser(token);
      const user = data?.user;
      if (error || !user) return res.status(401).json({ error: 'Invalid or expired token' });

      const companyId = req.body?.[field];
      if (typeof companyId !== 'string' || !UUID.test(companyId)) {
        return res.status(400).json({ error: 'Missing required fields', required: [field] });
      }

      const { rows } = await pool.query(
        `SELECT role FROM company_users
         WHERE user_id = $1 AND company_id = $2 AND is_active = true`,
        [user.id, companyId]
      );
      if (rows[0]?.role !== 'admin') {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }

      req.callerUser = user;
      next();
    } catch (err) {
      console.error('❌ [Server] Admin check failed:', err.message);
      res.status(500).json({ error: 'Authorization check failed' });
    }
  };
}
