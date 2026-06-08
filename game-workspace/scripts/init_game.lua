-- Luawriter - Game Engine Logic Initialization
print("Loading Game Engine Components...")

local PlayerSystem = {}
PlayerSystem.players = {}

function PlayerSystem.onPlayerJoin(player)
    print("Player joined: " .. player.name .. " (ID: " .. player.id .. ")")
    table.insert(PlayerSystem.players, player)
    -- Trigger initial inventory loading
    player.inventory = { "wooden_sword", "health_potion" }
end

return PlayerSystem