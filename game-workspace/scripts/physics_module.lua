-- Purchased: Realistic 3D Gravity Physics Module
-- Configured for player: SteveCheck
local Physics = {}
Physics.gravity = -9.81
Physics.airResistance = 0.05

function Physics.applyForce(velocity, force, mass)
    return velocity + (force / mass)
end

return Physics