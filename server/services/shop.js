const path = require('path');
const fs = require('fs');
const { saveJsonAtomic } = require('../config');

module.exports = function(app, WORKSPACE_DIR, storeSettings, STORE_SETTINGS_FILE, salesLogs, SALES_LOGS_FILE, broadcast) {
  // Legacy checkout
  app.post('/api/shop/checkout', (req, res) => {
    res.json({ success: true, files: [] });
  });

  // Public storefront checkout
  app.post('/api/shop/public-checkout', (req, res) => {
    const { playerName, items } = req.body;
    if (!playerName || !items || !Array.isArray(items)) {
      return res.status(400).json({ error: 'Player name and items are required' });
    }
    if (!storeSettings.online) {
      return res.status(503).json({ error: 'Store is currently offline for maintenance.' });
    }
    try {
      const createdFiles = [];
      items.forEach(item => {
        let fileContent = '', filePath = '';
        if (item.id === 'item-physics') {
          filePath = path.join(WORKSPACE_DIR, 'scripts', 'physics_module.lua');
          fileContent = `-- Purchased: Realistic 3D Gravity Physics Module\n-- Configured for player: ${playerName}\nlocal Physics = {}\nPhysics.gravity = -9.81\nPhysics.airResistance = 0.05\n\nfunction Physics.applyForce(velocity, force, mass)\n    return velocity + (force / mass)\nend\n\nreturn Physics`;
        } else if (item.id === 'item-sql') {
          filePath = path.join(WORKSPACE_DIR, 'scripts', 'db_connector.lua');
          fileContent = `-- Purchased: PostgreSQL Core Connection Manager\n-- Configured for player: ${playerName}\nlocal Database = {}\nDatabase.connectionString = "postgresql://gamedev_db_admin@vps:5432/main_world"\n\nfunction Database.query(sql)\n    print("Executing query on VPS PostgreSQL: " .. sql)\n    return { success = true, rows = {} }\nend\n\nreturn Database`;
        } else if (item.id === 'item-vip') {
          filePath = path.join(WORKSPACE_DIR, 'scripts', 'vip_players.json');
          let currentVips = [];
          if (fs.existsSync(filePath)) { try { currentVips = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch(e) {} }
          if (!currentVips.includes(playerName)) currentVips.push(playerName);
          fileContent = JSON.stringify(currentVips, null, 2);
        } else if (item.id === 'item-coins') {
          filePath = path.join(WORKSPACE_DIR, 'scripts', 'player_coins.json');
          let currentCoins = {};
          if (fs.existsSync(filePath)) { try { currentCoins = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch(e) {} }
          currentCoins[playerName] = (currentCoins[playerName] || 0) + 1000;
          fileContent = JSON.stringify(currentCoins, null, 2);
        }
        if (filePath) {
          const parentDir = path.dirname(filePath);
          if (!fs.existsSync(parentDir)) fs.mkdirSync(parentDir, { recursive: true });
          fs.writeFileSync(filePath, fileContent, 'utf8');
          createdFiles.push(path.relative(WORKSPACE_DIR, filePath).replace(/\\/g, '/'));
        }
      });
      const totalCost = items.reduce((sum, i) => sum + i.price, 0);
      const newTx = { id: `tx-${Date.now()}`, playerName, items, total: parseFloat(totalCost.toFixed(2)), timestamp: new Date().toISOString() };
      salesLogs.unshift(newTx);
      if (salesLogs.length > 100) salesLogs.pop();
      saveJsonAtomic(SALES_LOGS_FILE, salesLogs);
      broadcast({ type: 'shop-purchase-broadcast', sale: newTx, salesLogs });
      if (storeSettings.webhookUrl) {
        console.log(`[Webhook Message dispatched to URL: ${storeSettings.webhookUrl}]`);
        console.log(`ALERT: Player "${playerName}" completed checkout of $${newTx.total}!`);
      }
      res.json({ success: true, files: createdFiles });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Store settings
  app.get('/api/shop/settings', (req, res) => { res.json(storeSettings); });
  app.post('/api/shop/settings', (req, res) => {
    Object.assign(storeSettings, req.body);
    saveJsonAtomic(STORE_SETTINGS_FILE, storeSettings);
    broadcast({ type: 'shop-settings-update', storeSettings });
    res.json({ success: true });
  });
};
