try { console.log("[iii] server loaded - mission entity relay active (/msync)."); } catch (e) {}

const DB_FILE = 'PlayerStats.xml';
let playerDB = {};
let dbLoadedSuccessfully = false; 

function ab2str(buf) { return String.fromCharCode.apply(null, new Uint8Array(buf)); }

function loadDatabase() {
    try {
        let file = openFile(DB_FILE, false);
        if (file) {
            let len = file.length;
            let data = file.readBytes(len);
            file.close();
            
            let str = ab2str(data).replace(/\u0000/g, '').trim();
            let rootStart = str.indexOf("<Root>");
            let rootEnd = str.lastIndexOf("</Root>");
            
            if (rootStart !== -1 && rootEnd !== -1) {
                str = str.substring(rootStart, rootEnd + 7); 
            }

            let lines = str.split("\n");
            let tempDB = {};

            lines.forEach(line => {
                if (line.includes("<Player")) {
                    let nameMatch = line.match(/name="([^"]+)"/);
                    let walletMatch = line.match(/wallet="(-?\d+)"/);
                    let skinMatch = line.match(/skin="(-?\d+)"/);
                    let weaponsMatch = line.match(/weapons="([^"]*)"/);

                    if (nameMatch) {
                        let name = nameMatch[1];
                        let wallet = walletMatch ? parseInt(walletMatch[1]) : 0;
                        let skin = skinMatch ? parseInt(skinMatch[1]) : -1;
                        let weaponsStr = weaponsMatch ? weaponsMatch[1] : "";
                        
                        let inventory = [];
                        if (weaponsStr) {
                            let parts = weaponsStr.split(";");
                            parts.forEach(p => {
                                let pair = p.split(",");
                                if (pair.length === 2) {
                                    inventory.push({ id: parseInt(pair[0]), ammo: parseInt(pair[1]) });
                                }
                            });
                        }

                        let key = name.toLowerCase();
                        tempDB[key] = { name: name, wallet: wallet, inventory: inventory, skin: skin };
                    }
                }
            });

            playerDB = tempDB;
            dbLoadedSuccessfully = true;
        } else {
            playerDB = {};
            dbLoadedSuccessfully = true; 
        }
    } catch (e) {
        dbLoadedSuccessfully = false;
    }
}
loadDatabase();

function saveDatabase() {
    if (!dbLoadedSuccessfully) return; 
    try {
        let xmlLines = [
            "<!-- SHIELD_PADDING_SHIELD_PADDING_SHIELD_PADDING_SHIELD_PADDING_SHIELD_PADDING_SHIELD_PADDING_SHIELD_PADDING_SHIELD -->",
            "<Root>"
        ];
        
        for (let key in playerDB) {
            let p = playerDB[key];
            let name = p.name || key;
            let wallet = p.wallet || 0;
            let skin = p.skin !== undefined ? p.skin : -1;
            let weaponsStr = "";
            
            if (p.inventory && p.inventory.length > 0) {
                weaponsStr = p.inventory.map(w => `${w.id},${w.ammo}`).join(";");
            }
            xmlLines.push(`\t<Player name="${name}" wallet="${wallet}" skin="${skin}" weapons="${weaponsStr}" />`);
        }
        xmlLines.push("</Root>");
        
        let output = xmlLines.join("\n");
        let TEMP_FILE = "PlayerStats_TEMP.xml";

        if (typeof saveTextFile === "function") {
            saveTextFile(TEMP_FILE, output);
        } else {
            let file = openFile(TEMP_FILE, true);
            if (file) {
                if (typeof file.truncate === "function") file.truncate(0); 
                if (typeof file.writeString === "function") file.writeString(output);
                else if (typeof file.write === "function") file.write(output);
                file.close();
            }
        }

        if (typeof removeFile === "function") removeFile(DB_FILE);
        else if (typeof deleteFile === "function") deleteFile(DB_FILE);

        if (typeof renameFile === "function") renameFile(TEMP_FILE, DB_FILE);
        else if (typeof saveTextFile === "function") saveTextFile(DB_FILE, output);
        
    } catch (e) {}
}

setInterval(() => { saveDatabase(); }, 60000);

function findPlayer(searchTerm) {
    if (!searchTerm) return null;
    let term = searchTerm.toLowerCase();
    let clients = getClients();
    for (let c of clients) {
        if (c.name.toLowerCase().includes(term) || c.index == parseInt(term)) return c;
    }
    return null;
}

function getRandomSkin() {
    let r = { min: 9, max: 80 };
    return Math.floor(Math.random() * (r.max - r.min + 1)) + r.min;
}

const GENERAL_SPAWNS = [
    { pos: new Vec3(897.0, -425.0, 15.0), heading: 3.14 },
    { pos: new Vec3(1136.0, -686.0, 15.0), heading: 0.0 },
    { pos: new Vec3(1074.0, -383.0, 15.0), heading: 1.5 },
    { pos: new Vec3(119.0, -177.0, 16.0), heading: 0.0 },
    { pos: new Vec3(154.0, -464.0, 16.0), heading: -1.5 },
    { pos: new Vec3(-317.0, 203.0, 59.5), heading: 1.0 }
];

function getDistance3D(v1, v2) {
    let dx = v1.x - v2.x; let dy = v1.y - v2.y; let dz = v1.z - v2.z;
    return Math.sqrt(dx*dx + dy*dy + dz*dz);
}

function getNearestSpawn(deathPos) {
    let nearest = GENERAL_SPAWNS[0];
    let minDist = getDistance3D(deathPos, nearest.pos);
    for (let i = 1; i < GENERAL_SPAWNS.length; i++) {
        let sp = GENERAL_SPAWNS[i];
        let dist = getDistance3D(deathPos, sp.pos);
        if (dist < minDist) { minDist = dist; nearest = sp; }
    }
    return nearest;
}

function clientIsHere(client) {
    if (!client) return false;
    try {
        let clients = getClients();
        for (let c of clients) {
            if (c && c.index === client.index) return true;
        }
    } catch (e) {}
    return false;
}

function safeGetPeds() {
    try {
        if (typeof getPeds !== "function") return [];
        let peds = getPeds();
        return Array.isArray(peds) ? peds : [];
    } catch (e) {
        return [];
    }
}

function safeGetVehicles() {
    try {
        if (typeof getVehicles !== "function") return [];
        let vehicles = getVehicles();
        return Array.isArray(vehicles) ? vehicles : [];
    } catch (e) {
        return [];
    }
}

function safeGetOccupants(vehicle) {
    try {
        let occupants = vehicle ? vehicle.getOccupants() : null;
        return Array.isArray(occupants) ? occupants : [];
    } catch (e) {
        return [];
    }
}

function getPlayerRecord(client) {
    if (!client || !client.name) return null;
    let key = client.name.toLowerCase();
    let rec = playerDB[key];
    if (!rec) {
        rec = { name: client.name, wallet: 0, inventory: [], skin: getRandomSkin() };
        playerDB[key] = rec;
    }
    if (!Array.isArray(rec.inventory)) rec.inventory = [];
    if (rec.skin === undefined || rec.skin === null || rec.skin === -1) rec.skin = getRandomSkin();
    if (typeof rec.wallet !== "number" || !isFinite(rec.wallet)) rec.wallet = 0;
    return rec;
}

addEventHandler("onPlayerJoin", function(event, client) {
    let key = client.name.toLowerCase(); 
    if (!playerDB[key]) {
        playerDB[key] = { name: client.name, wallet: 0, inventory: [], skin: -1 };
    }
    
    if (playerDB[key].skin === -1 || playerDB[key].skin === undefined) {
        playerDB[key].skin = getRandomSkin();
    }
    
    message(`${client.name} joined the server.`, 0x00FF00FF);
});

addNetworkHandler("c_requestSpawn", (client) => {
    if (!client) return;
    if (client.player) return;
    let key = client.name.toLowerCase();
    let skinId = (playerDB[key] && playerDB[key].skin !== undefined && playerDB[key].skin !== -1)
        ? playerDB[key].skin
        : getRandomSkin();
        
    let spawnData = GENERAL_SPAWNS[0];
    spawnPlayer(client, spawnData.pos, spawnData.heading, skinId);
    fadeCamera(client, true, 1.0);
    console.log(`[SPAWN] Handshake spawn triggered for ${client.name}`);
});

addCommandHandler("spawn", (cmd, params, client) => {
    if (!client) return;
    let key = client.name.toLowerCase();
    let skinId = (playerDB[key] && playerDB[key].skin !== undefined && playerDB[key].skin !== -1)
        ? playerDB[key].skin
        : getRandomSkin();
    let spawnData = GENERAL_SPAWNS[0];
    spawnPlayer(client, spawnData.pos, spawnData.heading, skinId);
    fadeCamera(client, true, 1.0);
    messageClient("You have been respawned.", client, 0x00FF00FF);
});

addEventHandler("onPedSpawn", function(event, ped) {
    if (!ped.isType(ELEMENT_PLAYER)) return;
    let client = getClientFromPlayerElement(ped);
    if (!client) return;

    let pData = getPlayerRecord(client);
    if (!pData) return;
    
    setTimeout(() => {
        if (!client || !client.player) return;
        triggerNetworkEvent("c_set100Percent", client);
        triggerNetworkEvent("c_setHealth", client, 100.0, 100.0);
        triggerNetworkEvent("setMoney", client, pData.wallet);
        triggerNetworkEvent("c_syncWeps", client, JSON.stringify(pData.inventory));
        triggerNetworkEvent("c_showHelp", client, 1);
        
        setTimeout(() => {
            if (client && client.player) triggerNetworkEvent("c_showHelp", client, 2);
        }, 6000);
    }, 1500);
});

addEventHandler("onPedWasted", function(event, ped) {
    if (!ped.isType(ELEMENT_PLAYER)) return;
    let client = getClientFromPlayerElement(ped);
    if (!client) return;

    let key = client.name.toLowerCase();
    let deathPos = ped.position; 
    message(`${client.name} died.`, 0xFFFFA500);
    triggerNetworkEvent("c_resetWanted", client);
    
    setTimeout(() => {
        if (client) {
            let spawnData = getNearestSpawn(deathPos);
            let skinId = (playerDB[key] && playerDB[key].skin !== undefined && playerDB[key].skin !== -1)
                ? playerDB[key].skin
                : getRandomSkin();

            spawnPlayer(client, spawnData.pos, spawnData.heading, skinId);
            fadeCamera(client, true, 1.0);
        }
    }, 2500);
});

addEventHandler("onPlayerQuit", function(event, client, quitReason) {
    let sData = getMissionSession(client);
    if (sData) {
        if (sData.isLeader) sData.session.cancel();
        else sData.session.removeTeammate(client);
    }
});

const WEAPON_MAP = {
    "fist":0, "bat":1, "pistol":2, "colt":2, "uzi":3, "shotgun":4, "ak47":5, "m16":6, 
    "sniper":7, "rocket":8, "rpg":8, "flamethrower":9, "molotov":10, "grenade":11, "bomb":12
};

addCommandHandler("wep", (cmd, params, client) => {
    if (!client.player) return;
    if (!params) return messageClient("Usage: /wep [Name/ID] [Ammo]", client, 0xFFFFA500);
    
    let args = params.split(" ");
    let wepInput = args[0].toLowerCase();
    
    let wepId = WEAPON_MAP[wepInput] !== undefined ? WEAPON_MAP[wepInput] : parseInt(wepInput);
    let ammo = parseInt(args[1]) || 4000; 
    
    if (isNaN(wepId) || wepId < 0 || wepId > 12) return messageClient("Invalid GTA 3 weapon.", client, 0xFFFFA500);
    
    triggerNetworkEvent("c_giveWep", client, wepId, ammo);
    
    let rec = getPlayerRecord(client);
    if (!rec) return;
    let inv = rec.inventory;
    let existing = inv.find(w => w.id === wepId);
    if (existing) existing.ammo += ammo;
    else inv.push({ id: wepId, ammo: ammo });
    
    messageClient(`Given weapon ID ${wepId} with ${ammo} ammo.`, client, 0x00FF00FF);
});

addCommandHandler("removewep", (cmd, params, client) => {
    if (!client.player) return;
    let wepId = parseInt(params);
    if (isNaN(wepId)) return messageClient("Usage: /removewep [ID]", client, 0xFFFFA500);
    
    let rec = getPlayerRecord(client);
    if (!rec) return;
    let inv = rec.inventory.filter(w => w.id !== wepId);
    rec.inventory = inv;
    
    triggerNetworkEvent("c_syncWeps", client, JSON.stringify(inv));
    messageClient(`Removed weapon ${wepId}.`, client, 0x00FF00FF);
});

addCommandHandler("clearweps", (cmd, params, client) => {
    if (!client.player) return;
    let rec = getPlayerRecord(client);
    if (!rec) return;
    rec.inventory = [];
    triggerNetworkEvent("c_clearWeps", client);
    messageClient("Cleared all weapons.", client, 0x00FF00FF);
});

addCommandHandler("skin", (cmd, params, client) => {
    if (!client.player) return;
    let skinId = parseInt(params);
    if (isNaN(skinId)) return messageClient("Usage: /skin [ID]", client, 0xFFFFA500);

    let rec = getPlayerRecord(client);
    if (!rec) return;
    rec.skin = skinId;
    client.player.modelIndex = skinId;
    messageClient(`Skin changed to ${skinId} and saved!`, client, 0x00FF00FF);
});

addCommandHandler("money", (cmd, params, client) => {
    if (!client.player) return;
    let amount = parseInt(params);
    if (isNaN(amount)) return messageClient("Usage: /money [amount]", client, 0xFFFFA500);
    
    let rec = getPlayerRecord(client);
    if (!rec) return;
    rec.wallet = amount;
    triggerNetworkEvent("setMoney", client, amount);
});

addCommandHandler("hp", (cmd, params, client) => {
    if (!client.player) return;
    let amount = parseInt(params); if (isNaN(amount)) amount = 250; 
    triggerNetworkEvent("c_setHealth", client, amount, client.player.armour);
    messageClient(`Health set to ${amount}.`, client, 0x00FF00FF);
});
addCommandHandler("health", (cmd, params, client) => {
    if (!client.player) return;
    let amount = parseInt(params); if (isNaN(amount)) amount = 250; 
    triggerNetworkEvent("c_setHealth", client, amount, client.player.armour);
});

addCommandHandler("armor", (cmd, params, client) => {
    if (!client.player) return;
    let amount = parseInt(params); if (isNaN(amount)) amount = 250;
    triggerNetworkEvent("c_setHealth", client, client.player.health, amount);
});
addCommandHandler("armour", (cmd, params, client) => {
    if (!client.player) return;
    let amount = parseInt(params); if (isNaN(amount)) amount = 250;
    triggerNetworkEvent("c_setHealth", client, client.player.health, amount);
});

addCommandHandler("givemoney", (cmd, params, client) => {
    if (!client.player) return;
    let amount = parseInt(params);
    if (isNaN(amount)) return messageClient("Usage: /givemoney [amount]", client, 0xFFFFA500);
    
    let rec = getPlayerRecord(client);
    if (!rec) return;
    rec.wallet += amount;
    triggerNetworkEvent("setMoney", client, rec.wallet);
});

addCommandHandler("goto", (cmd, params, client) => {
    if (!client.player) return;
    let target = findPlayer(params);
    if (!target || !target.player) return messageClient("Player not found or not spawned.", client, 0xFFFFA500);
    
    let tarPos = target.player.position;
    client.player.position = new Vec3(tarPos.x + 2.0, tarPos.y + 2.0, tarPos.z);
    client.player.interior = target.player.interior;
    message(`${client.name} teleported to ${target.name}`, 0xFF9900FF);
});

const GTA3_VEHICLES = [
    "landstalker", "idaho", "stinger", "linerunner", "perennial", "sentinel", "patriot", 
    "firetruck", "trashmaster", "stretch", "manana", "infernus", "blista", "pony", "mule", 
    "cheetah", "ambulance", "fbi", "moonbeam", "esperanto", "taxi", "kuruma", "bobcat", 
    "mrwhoopee", "bfinjection", "corpse", "police", "enforcer", "securicar", "banshee", 
    "predator", "bus", "rhino", "barracks", "train", "chopper", "dodo", "coach", "cabbie", 
    "stallion", "rumpo", "rcbandit", "bellyup", "mrwongs", "mafia", "yardie", "yakuza", 
    "diablos", "columbian", "hoods", "airtrain", "deaddodo", "speeder", "reefer", 
    "panlantian", "flatbed", "yankee", "borgnine"
];

let playerTempVehicles = new Map(); 

function wipeAllPlayerVehicles(clientName) {
    let key = clientName.toLowerCase();
    let vehIDs = playerTempVehicles.get(key);
    
    if (vehIDs && vehIDs.length > 0) {
        vehIDs.forEach(id => {
            let veh = getElementFromId(id);
            if (veh && veh.isType(ELEMENT_VEHICLE)) {
                try { destroyElement(veh); } catch(e) {}
            }
        });
        playerTempVehicles.set(key, []);
        return true; 
    }
    return false;
}

addCommandHandler("veh", (cmd, params, client) => {
    if (!client.player) return;
    if (!params) return messageClient("Usage: /veh [Name/ID]", client, 0xFFFFA500);

    let nameInput = params.toLowerCase().replace(/[^a-z0-9]/g, ""); 
    let index = GTA3_VEHICLES.findIndex(v => v.includes(nameInput));
    let model = index !== -1 ? (index + 90) : parseInt(params);

    if (isNaN(model) || model < 90 || model > 143) {
        return messageClient("Invalid vehicle name or ID.", client, 0xFFFFA500);
    }
    
    let key = client.name.toLowerCase();
    if (!playerTempVehicles.has(key)) playerTempVehicles.set(key, []);
    
    let pPos = client.player.position;
    let veh = gta.createVehicle(model, new Vec3(pPos.x + 3.0, pPos.y, pPos.z + 1.0));
    
    playerTempVehicles.get(key).push(veh.id);
    client.player.warpIntoVehicle(veh, 0);
    
    let vehName = GTA3_VEHICLES[model - 90] ? GTA3_VEHICLES[model - 90].toUpperCase() : "VEHICLE";
    messageClient(`Spawned a temporary ${vehName}.`, client, 0x00FFFFFF);
});

addEventHandler("onPedExitVehicle", function(event, ped, vehicle) {
    if (!ped.isType(ELEMENT_PLAYER)) return;
    let client = getClientFromPlayerElement(ped);
    if (!client) return;

    let key = client.name.toLowerCase();
    let vehIDs = playerTempVehicles.get(key);

    if (vehIDs && vehIDs.includes(vehicle.id)) {
        wipeAllPlayerVehicles(client.name);
        messageClient("All temporary vehicles cleared.", client, 0xFF9900FF);
    }
});

addEventHandler("onPedWasted", function(event, ped) {
    if (!ped.isType(ELEMENT_PLAYER)) return;
    let client = getClientFromPlayerElement(ped);
    if (client) wipeAllPlayerVehicles(client.name);
});

addEventHandler("onPlayerQuit", function(event, client, quitReason) {
    wipeAllPlayerVehicles(client.name);
    playerTempVehicles.delete(client.name.toLowerCase()); 
});

addEventHandler("onPlayerJoin", function(event, client) {
    wipeAllPlayerVehicles(client.name);
});

addCommandHandler("selfdrive", (cmd, params, client) => {
    if (!client.player || !client.player.vehicle) return messageClient("Must be in a vehicle.", client, 0xFFFFA500);
    let args = params.split(" ");
    let x = parseFloat(args[0]), y = parseFloat(args[1]), z = parseFloat(args[2]);
    triggerNetworkEvent("c_selfdrive", client, x, y, z);
});

addCommandHandler("wanted", (cmd, params, client) => {
    let level = parseInt(params);
    if (isNaN(level) || level < 0 || level > 6) return messageClient("Usage: /wanted [0-6]", client, 0xFFFFA500);
    triggerNetworkEvent("c_setWanted", client, level);
});

addCommandHandler("fix", (cmd, params, client) => {
    if (client.player && client.player.vehicle) client.player.vehicle.fix();
});

addCommandHandler("flip", (cmd, params, client) => {
    if (client.player && client.player.vehicle) {
        client.player.vehicle.turnVelocity = new Vec3(0, 0, 0);
        client.player.vehicle.setRotation(new Vec3(0, 0, client.player.vehicle.heading));
    }
});

addCommandHandler("kill", (cmd, params, client) => {
    if (!client.player) return;
    triggerNetworkEvent("c_setHealth", client, 0.0, 0.0);
});

addCommandHandler("eject", (cmd, params, client) => {
    if (!client.player) return;
    let target = findPlayer(params);
    if (!target || !target.player || !target.player.vehicle) return messageClient("Invalid target.", client, 0xFFFFA500);
    triggerNetworkEvent("c_eject", target);
});

let activeMissions = [];

function getMissionSession(client) {
    for (let s of activeMissions) {
        if (s.leader === client) return { session: s, isLeader: true };
        if (s.teammates.includes(client)) return { session: s, isLeader: false };
    }
    return null;
}

const MISSION_TARGETS = {
    1: { name: '8-Balls Health:', modelId: 9 },
    2: { name: 'Salvatores Health:', modelId: 17 }
};

class MissionSession {
    constructor(leader, teammates, missionId) {
        this.leader = leader;
        this.teammates = teammates;
        this.missionId = missionId;
        this.active = false;
        this.pollTimer = null;
        this.vipSpawned = false;
        this.targetBaseline = new Set();
    }

    start() {
        this.active = true;

        msyncEnd(this);

        let targetData = MISSION_TARGETS[this.missionId];
        if (targetData) {
            let wantedModels = (Array.isArray(targetData) ? targetData : [targetData]).map(v => v.modelId);
            safeGetPeds().forEach(p => {
                if (p && p.id !== undefined && wantedModels.includes(p.modelIndex)) this.targetBaseline.add(p.id);
            });
        }

        this.leader.setData("mission", this);
        activeMissions.push(this); 
        
        let mateNames = this.teammates.map(t => t.name).join(", ");
        let startMsg = mateNames.length > 0 
            ? `${this.leader.name} started Mission ${this.missionId} with ${mateNames}.` 
            : `${this.leader.name} started Mission ${this.missionId}.`;
        message(startMsg, 0xFFFFA500);
        
        this.teammates.forEach(t => triggerNetworkEvent("c_missionAnims", t, [], true));
        triggerNetworkEvent("c_startMission", this.leader, this.missionId);
        triggerNetworkEvent("c_giveWep", this.leader, 3, 1000);

        this.teammates.forEach(t => {
            fadeCamera(t, false, 2.0);
            messageClient("Waiting for leader's cutscene...", t, 0x00FF00FF);
        });

        if (this.teammates.length > 0) {
            setTimeout(() => {
                if (!this.leader.player || !this.active) return;
                let pos = this.leader.player.position;
                
                this.teammates.forEach((t, i) => {
                    if (!t.player) return;
                    let wasInVehicle = false;
                    try {
                        if (t.player.vehicle) {
                            wasInVehicle = true;
                            triggerNetworkEvent("c_eject", t); 
                        }
                    } catch (e) {}

                    let safeDelay = wasInVehicle ? 1500 : 50;

                    setTimeout(() => {
                        try {
                            if (!t.player || !this.active) return;
                            
                            t.player.position = new Vec3(pos.x + (2 * (i + 1)), pos.y + 2, pos.z + 1);
                            t.player.interior = this.leader.player.interior;
                            t.player.dimension = this.leader.player.dimension;
                            
                            triggerNetworkEvent("c_giveWep", t, 3, 1000);
                            fadeCamera(t, true, 2.0);
                            
                            let vip = MISSION_TARGETS[this.missionId];
                            if (vip) {
                                let title = Array.isArray(vip) ? "Robbery Team" : vip.name;
                                let modelPayload = Array.isArray(vip) ? JSON.stringify(vip.map(v => v.modelId)) : vip.modelId;
                                triggerNetworkEvent("c_syncVip", t, title, modelPayload);
                            }
                        } catch (e) {
                            try { fadeCamera(t, true, 1.0); } catch(ex) {}
                        }
                    }, safeDelay);
                });
            }, 10000); 
        }

        this.pollTimer = setInterval(() => this.poll(), 1500);
    }

    poll() {
        if (!this.active) return;
        if (!this.leader || !this.leader.player || this.leader.player.health <= 0) {
            return this.fail("The leader died or disconnected!");
        }

        let targetData = MISSION_TARGETS[this.missionId];
        if (!targetData) return;

        let vips = Array.isArray(targetData) ? targetData : [targetData];
        let peds = safeGetPeds();
        let leaderPos = this.leader.player.position;
        let anyVipDead = false;
        let anyVipFound = false;

        for (let p of peds) {
            if (!p || p.isType(ELEMENT_PLAYER)) continue;
            if (this.targetBaseline.has(p.id)) continue;

            let isVip = false;
            for (let vip of vips) {
                if (vip.modelId === p.modelIndex) { isVip = true; break; }
            }
            if (!isVip) continue;

            try {
                if (getDistance3D(p.position, leaderPos) > 150.0) continue;
            } catch (e) { continue; }

            anyVipFound = true;
            if (p.health <= 0) anyVipDead = true;
        }

        if (anyVipFound) this.vipSpawned = true;
        if (this.vipSpawned && anyVipDead) {
            return this.fail("A team member died or objective was lost!");
        }
    }

    fail(reason) {
        this.active = false;
        if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
        activeMissions = activeMissions.filter(s => s !== this);
        msyncEnd(this);

        try { if (this.leader) this.leader.setData("mission", null); } catch (e) {}

        message(`Mission Failed: ${reason}`, 0xFFFFA500);

        this.teammates.forEach(t => {
            try {
                if (t && clientIsHere(t) && t.player) {
                    fadeCamera(t, true, 1.0);
                    triggerNetworkEvent("c_missionEnd", t, false, 0);
                }
            } catch (e) {}
        });

        try {
            if (this.leader && clientIsHere(this.leader) && this.leader.player) {
                triggerNetworkEvent("c_missionEnd", this.leader, false, 0);
            }
        } catch (e) {}
    }

    finish() {
        this.active = false;
        if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
        activeMissions = activeMissions.filter(s => s !== this);
        msyncEnd(this);

        try { if (this.leader) this.leader.setData("mission", null); } catch (e) {}

        let reward = 1500;
        message(`Mission Passed! ${this.leader ? this.leader.name : "The"} crew earned $${reward}`, 0x00FF00FF);

        this.teammates.forEach(t => {
            try {
                if (t && clientIsHere(t) && t.player) {
                    fadeCamera(t, true, 1.0);
                    triggerNetworkEvent("c_missionEnd", t, true, reward);

                    let rec = getPlayerRecord(t);
                    if (rec) {
                        rec.wallet += reward;
                        triggerNetworkEvent("setMoney", t, rec.wallet);
                    }
                }
            } catch (e) {}
        });

        try {
            if (this.leader && clientIsHere(this.leader) && this.leader.player) {
                triggerNetworkEvent("c_missionEnd", this.leader, true, reward);
                let rec = getPlayerRecord(this.leader);
                if (rec) {
                    rec.wallet += reward;
                    triggerNetworkEvent("setMoney", this.leader, rec.wallet);
                }
            }
        } catch (e) {}
    }

    cancel() {
        this.active = false;
        if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
        activeMissions = activeMissions.filter(s => s !== this);
        msyncEnd(this);

        try { if (this.leader) this.leader.setData("mission", null); } catch (e) {}

        if (this.leader && clientIsHere(this.leader)) message(`${this.leader.name} cancelled their mission.`, 0xFFFFA500);

        this.teammates.forEach(t => {
            try {
                if (t && clientIsHere(t) && t.player) {
                    fadeCamera(t, true, 1.0);
                    triggerNetworkEvent("c_missionEnd", t, false, 0);
                }
            } catch (e) {}
        });

        try {
            if (this.leader && clientIsHere(this.leader) && this.leader.player) {
                triggerNetworkEvent("c_missionEnd", this.leader, false, 0);
            }
        } catch (e) {}
    }

    removeTeammate(client) {
        this.teammates = this.teammates.filter(t => t !== client);
        if (!clientIsHere(client)) return;
        try { fadeCamera(client, true, 1.0); } catch (e) {}
        triggerNetworkEvent("c_missionEnd", client, false);
        messageClient("You left the mission.", client, 0xFF9900FF);
    }
}

addCommandHandler("mission", (cmd, params, client) => {
    if (getMissionSession(client)) return messageClient("You are already on a mission.", client, 0xFFFFA500);
    
    let args = params.split(" ");
    let id = parseInt(args[0]);
    if (isNaN(id)) return messageClient("Usage: /mission [ID] [Player1] [Player2]...", client, 0xFFFFA500);

    let mates = [];
    for (let i = 1; i < args.length; i++) {
        let t = findPlayer(args[i]);
        if (t && t !== client) {
            if (getMissionSession(t)) return messageClient(`${t.name} is already busy on another mission!`, client, 0xFFFFA500);
            mates.push(t);
        }
    }

    let session = new MissionSession(client, mates, id);
    session.start();
});

addCommandHandler("cancelmission", (cmd, params, client) => {
    let sData = getMissionSession(client);
    if (!sData) {
        triggerNetworkEvent("c_missionEnd", client, false);
        return messageClient("You are not on a mission.", client, 0xFFFFA500);
    }

    if (sData.isLeader) sData.session.cancel(); 
    else sData.session.removeTeammate(client); 
});

addCommandHandler("msync", (cmd, params, client) => {
    if (!client) return;

    let target = params ? findPlayer(params) : null;
    let sData = target ? getMissionSession(target) : getMissionSession(client);

    if (!sData || !sData.session.active) {
        let probeTarget = target || client;
        if (!clientIsHere(probeTarget)) return messageClient("[MSYNC] Player not found.", client, 0xFFFF00FF);
        msyncProbeRequester.set(probeTarget.index, client);
        try { triggerNetworkEvent("c_msyncProbe", probeTarget); } catch (e) {}
        return messageClient(`[MSYNC] No active mission relay - asking ${probeTarget.name}'s client what it can see...`, client, 0xFFFF00FF);
    }

    let leader = sData.session.leader;
    let state = msyncGetState(leader);
    if (state) {
        let failed = state.pickupFailures || 0;
        messageClient(`[MSYNC] ${leader.name} (mission ${sData.session.missionId}) - crew copies: ${state.pickups.size} pickups, ${state.markers.size} markers, ${state.blips.size} blips${failed > 0 ? `, ${failed} pickups failed to create` : ""}.`, client, 0x00FF00FF);
    } else {
        messageClient(`[MSYNC] Mission ${sData.session.missionId} is running but the leader's client has not published any mission pickups/markers/blips yet.`, client, 0xFFFF00FF);
    }

    msyncProbeRequester.set(leader.index, client);
    try { triggerNetworkEvent("c_msyncProbe", leader); } catch (e) {}
    messageClient("[MSYNC] Asking the leader's client what it can see...", client, 0xFFFF00FF);
});

addNetworkHandler("s_msyncProbe", (client, text) => {
    let requester = msyncProbeRequester.get(client.index) || null;
    msyncProbeRequester.delete(client.index);

    let line = (text === null || text === undefined) ? "" : String(text);
    if (line.length > 300) line = line.substring(0, 300);
    console.log(`[MSYNC] ${client.name}: ${line}`);

    if (requester && clientIsHere(requester)) messageClient(line, requester, 0xFFFF00FF);
});

addCommandHandler("onmission", (cmd, params, client) => {
    let target = findPlayer(params) || client;
    let sData = getMissionSession(target);
    if (!sData) return messageClient(`${target.name} is not on a mission.`, client, 0xFFFFA500);
    
    let s = sData.session;
    let teammateNames = s.teammates.map(t => t.name).join(", ") || "None";
    messageClient(`[MISSION] Leader: ${s.leader.name} | Mission: ${s.missionId} | Crew: ${teammateNames}`, client, 0xFFFFA500);
});

addNetworkHandler("s_missionEnded", (client, passed) => {
    let sData = getMissionSession(client);
    if (sData && sData.isLeader) {
        if (passed) sData.session.finish(); 
        else sData.session.fail("Mission objectives failed."); 
    }
});

addNetworkHandler("s_syncVipHealth", (client, hp, maxHp, x, y, z) => {
    let sData = getMissionSession(client);
    if (!sData || !sData.isLeader || !sData.session.active) return;
    sData.session.teammates.forEach(t => triggerNetworkEvent("c_syncVipHealth", t, hp, maxHp, x, y, z));
});

const MSYNC_MAX_PER_KIND = 64;
const MSYNC_PICKUP_MATCH_DISTANCE = 3.0;
const MSYNC_COORD_LIMIT = 3000.0;
const MSYNC_HEIGHT_LIMIT = 1500.0;
const MSYNC_PICKUP_STREAM_IN = 100.0;
const MSYNC_PICKUP_STREAM_OUT = 150.0;

let missionSyncs = new Map();
let msyncProbeRequester = new Map();

function msyncNum(value, min, max) {
    if (value === null || value === undefined) return null;
    let n = Number(value);
    if (!isFinite(n) || n < min || n > max) return null;
    return n;
}

function msyncEntry(raw, kind) {
    if (!raw || typeof raw.i !== "number" || !isFinite(raw.i)) return null;

    let x = msyncNum(raw.x, -MSYNC_COORD_LIMIT, MSYNC_COORD_LIMIT);
    let y = msyncNum(raw.y, -MSYNC_COORD_LIMIT, MSYNC_COORD_LIMIT);
    let z = msyncNum(raw.z, -MSYNC_HEIGHT_LIMIT, MSYNC_HEIGHT_LIMIT);
    if (x === null || y === null || z === null) return null;

    let entry = { i: Math.floor(raw.i), x: x, y: y, z: z };

    if (kind === "p") {
        let model = msyncNum(raw.model, 1, 2000);
        if (model === null) return null;
        let ptype = msyncNum(raw.ptype, 1, 20);
        entry.model = Math.floor(model);
        entry.ptype = (ptype === null) ? 2 : Math.floor(ptype);
    } else if (kind === "m") {
        let radius = msyncNum(raw.r, 0.1, 50.0);
        entry.r = (radius === null) ? 1.5 : radius;
        let colour = msyncNum(raw.c, 0, 4294967295);
        entry.c = (colour === null) ? null : Math.floor(colour);
    }

    return entry;
}

function msyncGetState(client) {
    if (!client) return null;
    return missionSyncs.get(client.index) || null;
}

function msyncBegin(leader) {
    let stale = missionSyncs.get(leader.index);
    if (stale) {
        stale.pickups.forEach(tracked => { try { destroyElement(tracked.element); } catch (e) {} });
        missionSyncs.delete(leader.index);
    }

    let state = {
        pickups: new Map(),
        markers: new Map(),
        blips: new Map(),
        pickupFailures: 0
    };
    missionSyncs.set(leader.index, state);
    return state;
}

function msyncCreatePickup(entry, session) {
    let pickup = null;
    try {
        pickup = gta.createPickup(entry.model, new Vec3(entry.x, entry.y, entry.z), entry.ptype);
    } catch (e) {
        console.log(`[MSYNC] gta.createPickup(model ${entry.model}, type ${entry.ptype}) failed: ${e}`);
        pickup = null;
    }
    if (!pickup) return null;

    try { pickup.streamInDistance = MSYNC_PICKUP_STREAM_IN; } catch (e) {}
    try { pickup.streamOutDistance = MSYNC_PICKUP_STREAM_OUT; } catch (e) {}

    try {
        if (typeof pickup.setExistsFor === "function") pickup.setExistsFor(session.leader, false);
    } catch (e) {}

    let crewCanSee = true;
    session.teammates.forEach(t => {
        try {
            if (typeof pickup.existsFor === "function" && pickup.existsFor(t) === false) crewCanSee = false;
        } catch (e) {}
    });

    if (!crewCanSee) {
        console.log("[MSYNC] Pickup visibility scoping is not supported here - the crew copy is shown to everyone.");
        try { pickup.clearExistsFor(); } catch (e) {}
    }

    return pickup;
}

function msyncBroadcast(session) {
    if (!session || !session.active || !session.leader) return;
    let state = msyncGetState(session.leader);
    if (!state) return;

    let payload = { p: [], m: [], b: [] };
    state.pickups.forEach((tracked, id) => payload.p.push({ i: id, x: tracked.x, y: tracked.y, z: tracked.z }));
    state.markers.forEach(entry => payload.m.push(entry));
    state.blips.forEach(entry => payload.b.push(entry));

    let json = JSON.stringify(payload);
    session.teammates.forEach(t => {
        if (!t || !clientIsHere(t) || !t.player) return;
        triggerNetworkEvent("c_msyncState", t, json);
    });
}

function msyncApplySection(kind, section, state, session) {
    if (!section || typeof section !== "object") return;

    if (Array.isArray(section.r)) {
        section.r.slice(0, MSYNC_MAX_PER_KIND).forEach(rawId => {
            let id = msyncNum(rawId, -2147483648, 2147483647);
            if (id === null) return;
            id = Math.floor(id);

            if (kind === "p") {
                let tracked = state.pickups.get(id);
                if (!tracked) return;
                try { destroyElement(tracked.element); } catch (e) {}
                state.pickups.delete(id);
            } else if (kind === "m") {
                state.markers.delete(id);
            } else {
                state.blips.delete(id);
            }
        });
    }

    let incoming = [];
    if (Array.isArray(section.a)) incoming = incoming.concat(section.a.slice(0, MSYNC_MAX_PER_KIND));
    if (Array.isArray(section.u)) incoming = incoming.concat(section.u.slice(0, MSYNC_MAX_PER_KIND));

    incoming.forEach(raw => {
        let entry = msyncEntry(raw, kind);
        if (!entry) return;

        if (kind === "p") {
            let existing = state.pickups.get(entry.i);
            if (existing) {
                existing.x = entry.x;
                existing.y = entry.y;
                existing.z = entry.z;
                try { existing.element.position = new Vec3(entry.x, entry.y, entry.z); } catch (e) {}
                return;
            }

            let tooClose = false;
            let here = new Vec3(entry.x, entry.y, entry.z);
            state.pickups.forEach(tracked => {
                if (tooClose) return;
                try {
                    if (getDistance3D(new Vec3(tracked.x, tracked.y, tracked.z), here) < MSYNC_PICKUP_MATCH_DISTANCE) tooClose = true;
                } catch (e) {}
            });
            if (tooClose) return;

            let pickup = msyncCreatePickup(entry, session);
            if (pickup) state.pickups.set(entry.i, { element: pickup, x: entry.x, y: entry.y, z: entry.z });
            else state.pickupFailures = (state.pickupFailures || 0) + 1;
        } else if (kind === "m") {
            state.markers.set(entry.i, entry);
        } else {
            state.blips.set(entry.i, entry);
        }
    });
}

function msyncEnd(session) {
    if (!session || !session.leader) return;
    let state = msyncGetState(session.leader);
    if (!state) return;

    state.pickups.forEach(tracked => { try { destroyElement(tracked.element); } catch (e) {} });
    missionSyncs.delete(session.leader.index);

    session.teammates.forEach(t => {
        if (!t || !clientIsHere(t)) return;
        try { triggerNetworkEvent("c_msyncState", t, '{"p":[],"m":[],"b":[]}'); } catch (e) {}
    });
}

addNetworkHandler("s_msync", (client, json) => {
    let sData = getMissionSession(client);
    if (!sData || !sData.isLeader || !sData.session.active) return;

    let batch = null;
    try { batch = JSON.parse(json); } catch (e) { return; }
    if (!batch || typeof batch !== "object") return;

    let state = msyncGetState(client) || msyncBegin(client);

    msyncApplySection("p", batch.p, state, sData.session);
    msyncApplySection("m", batch.m, state, sData.session);
    msyncApplySection("b", batch.b, state, sData.session);

    msyncBroadcast(sData.session);
});

addNetworkHandler("s_msyncPicked", (client, x, y, z) => {
    let sData = getMissionSession(client);
    if (!sData || sData.isLeader || !sData.session.active) return;

    let state = msyncGetState(sData.session.leader);
    if (!state) return;

    let px = msyncNum(x, -MSYNC_COORD_LIMIT, MSYNC_COORD_LIMIT);
    let py = msyncNum(y, -MSYNC_COORD_LIMIT, MSYNC_COORD_LIMIT);
    let pz = msyncNum(z, -MSYNC_HEIGHT_LIMIT, MSYNC_HEIGHT_LIMIT);
    if (px === null || py === null || pz === null) return;

    let point = new Vec3(px, py, pz);
    let bestId = null;
    let bestDist = MSYNC_PICKUP_MATCH_DISTANCE + 1.0;

    state.pickups.forEach((tracked, id) => {
        try {
            let dist = getDistance3D(new Vec3(tracked.x, tracked.y, tracked.z), point);
            if (dist < bestDist) {
                bestDist = dist;
                bestId = id;
            }
        } catch (e) {}
    });

    if (bestId === null) return;

    let tracked = state.pickups.get(bestId);
    try { destroyElement(tracked.element); } catch (e) {}
    state.pickups.delete(bestId);
    msyncBroadcast(sData.session);
});

let activeVipBlips = new Map();

setInterval(() => {
    let peds = getPeds();
    if (!peds) return;

    let isMissionActive = false;
    getClients().forEach(c => {
        if (getMissionSession(c)) isMissionActive = true;
    });

    if (!isMissionActive) {
        if (activeVipBlips.size > 0) {
            activeVipBlips.forEach(blip => { try { destroyElement(blip); } catch(e) {} });
            activeVipBlips.clear();
        }
        return;
    }

    peds.forEach(ped => {
        if (!ped || ped.isType(ELEMENT_PLAYER)) return;
        
        let isTarget = false;
        for (let mId in MISSION_TARGETS) {
            let targetData = MISSION_TARGETS[mId];
            let vips = Array.isArray(targetData) ? targetData : [targetData];
            
            vips.forEach(vip => {
                if (vip.modelId === ped.modelIndex) isTarget = true;
            });
        }

        if (isTarget && ped.health > 0) {
            if (!activeVipBlips.has(ped.id)) {
                let blip = gta.createBlipAttachedTo(ped, 4, 2, 0xFFFFFFFF, true, false);
                if (blip) {
                    blip.streamInDistance = 99999999;
                    blip.streamOutDistance = 99999999;
                    activeVipBlips.set(ped.id, blip);
                }
            }
        }
    });

    activeVipBlips.forEach((blip, pedId) => {
        let ped = getElementFromId(pedId);
        if (!ped || ped.health <= 0) {
            try { destroyElement(blip); } catch(e) {}
            activeVipBlips.delete(pedId);
        }
    });

}, 1000);

setInterval(() => {
    let vehicles = getVehicles();
    if (!vehicles) return;

    let toDestroy = new Set();
    for (let i = 0; i < vehicles.length; i++) {
        let veh1 = vehicles[i];
        if (!veh1 || !veh1.position || toDestroy.has(veh1)) continue;

        let occ1 = veh1.getOccupants();
        if (occ1 && occ1.length > 0) continue;

        for (let j = i + 1; j < vehicles.length; j++) {
            let veh2 = vehicles[j];
            if (!veh2 || !veh2.position || toDestroy.has(veh2)) continue;

            let occ2 = veh2.getOccupants();
            if (occ2 && occ2.length > 0) continue;

            if (getDistance3D(veh1.position, veh2.position) < 2.0) {
                toDestroy.add(veh2);
            }
        }
    }

    toDestroy.forEach(veh => { try { destroyElement(veh); } catch(e) {} });
}, 77);

const BLIP_COLORS = [0xFF0000FF, 0x00FF00FF, 0x0000FFFF, 0xFFFF00FF, 0xFF00FFFF, 0x00FFFFFF, 0xFF8800FF];

setInterval(() => {
    try {
        let clients = getClients();
        let list = [];

        for (let c of clients) {
            if (!c || !c.player || c.player.health <= 0) continue;
            let pos = c.player.position;
            if (!pos) continue;

            list.push({
                id: c.index,
                x: Math.round(pos.x * 10) / 10,
                y: Math.round(pos.y * 10) / 10,
                z: Math.round(pos.z * 10) / 10,
                col: BLIP_COLORS[c.index % BLIP_COLORS.length]
            });
        }

        triggerNetworkEvent("c_syncPlayerBlips", null, JSON.stringify(list));
    } catch (e) {}
}, 400);

let crashLogs = [];

addNetworkHandler("s_crashLog", (client, step, details) => {
    let logEntry = { time: new Date().toLocaleTimeString(), player: client.name, step: step, details: details };
    crashLogs.push(logEntry);
    if (crashLogs.length > 50) crashLogs.shift();
    try { saveTextFile("CrashTracker.json", JSON.stringify(crashLogs, null, 2)); } catch(e) {}
});

setTimeout(() => {
    try {
        let clients = getClients();
        clients.forEach(client => {
            if (client && !client.player) {
                let key = client.name.toLowerCase();
                if (!playerDB[key]) playerDB[key] = { name: client.name, wallet: 0, inventory: [], skin: -1 };
                if (playerDB[key].skin === -1 || playerDB[key].skin === undefined) playerDB[key].skin = getRandomSkin();
                
                let spawnData = GENERAL_SPAWNS[0];
                spawnPlayer(client, spawnData.pos, spawnData.heading, playerDB[key].skin);
                fadeCamera(client, true, 1.0);
            }
        });
    } catch (e) {}
}, 3000); 

let activeClientsMap = new Map();

addNetworkHandler("c_heartbeat", (client) => {
    activeClientsMap.set(client.index, Date.now());
});

setInterval(() => {
    let now = Date.now();
    let activeList = [];
    
    getClients().forEach(c => {
        let lastBeat = activeClientsMap.get(c.index) || 0;
        if (now - lastBeat < 3500) activeList.push(c.index);
    });
    
    triggerNetworkEvent("s_activeClients", null, JSON.stringify(activeList));
}, 2000);

addCommandHandler("set100", (cmd, params, client) => {
    if (!client.player) return;
    triggerNetworkEvent("c_set100Percent", client);
    messageClient("Triggered 100% completion script on your client.", client, 0x00FF00FF);
});

addEvent("OnPedEnteredSphereEx", 2);
addEvent("OnPedExitedSphereEx", 2);
addEvent("OnPedEnteredVehicleEx", 3);     
addEvent("OnPedExitedVehicleEx", 1);      
addEvent("OnPedEnteringVehicleEx", 3);    
addEvent("OnPedExitingVehicleEx", 3);     
addEvent("OnPedBusted", 1);               
addEvent("OnPedEnterSniperMode", 1);      
addEvent("OnPedExitSniperMode", 1);       
addEvent("OnPedChangeWeapon", 3);         
addEvent("OnPedChangeAmmo", 3);           
addEvent("OnPedDeathEx", 1);              
addEvent("OnPlayerDeathEx", 1);           
addEvent("OnPickupPickedUp", 2);          
addEvent("OnVehicleLightsChanged", 2);    
addEvent("OnVehicleSirenChanged", 2);     
addEvent("OnVehicleLockChanged", 2);      
addEvent("OnVehicleTaxiLightChanged", 2);  
addEvent("OnVehicleHealthChanged", 3);    
addEvent("OnVehicleHazardLightsChanged", 2);   
addEvent("OnVehicleInteriorLightChanged", 2); 
addEvent("OnPlayerMapLoaded", 2);         

addNetworkHandler("OnPedBusted", function (client, pedId) {
    let ped = getElementFromId(pedId);
    if (ped) triggerEvent("OnPedBusted", ped, ped);
});

addNetworkHandler("OnPedEnteredVehicleEx", function (client, pedId, vehicleId, seat) {
    let ped = getElementFromId(pedId);
    if (!ped || ped.syncer != client) return;
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle) return;

    let safeSeat = (seat !== undefined && seat !== null) ? parseInt(seat) : 0;
    if (isNaN(safeSeat)) safeSeat = 0;

    ped.setData("v.seat", safeSeat);
    triggerEvent("OnPedEnteredVehicleEx", ped, ped, vehicle, safeSeat);
});

addNetworkHandler("OnPedExitedVehicleEx", function (client, pedId) {
    let ped = getElementFromId(pedId);
    if (!ped || ped.syncer != client) return;

    ped.removeData("v.seat");
    triggerEvent("OnPedExitedVehicleEx", ped, ped);
});

addNetworkHandler("OnPedEnteringVehicleEx", function (client, pedId, vehicleId, seat) {
    let ped = getElementFromId(pedId);
    if (!ped || ped.syncer != client) return;
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle) return;

    let safeSeat = (seat !== undefined && seat !== null) ? parseInt(seat) : 0;
    if (isNaN(safeSeat)) safeSeat = 0;
    triggerEvent("OnPedEnteringVehicleEx", ped, ped, vehicle, safeSeat);
});

addNetworkHandler("OnPedExitingVehicleEx", function (client, pedId, vehicleId, seat) {
    let ped = getElementFromId(pedId);
    if (!ped || ped.syncer != client) return;
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle) return;

    let safeSeat = (seat !== undefined && seat !== null) ? parseInt(seat) : 0;
    if (isNaN(safeSeat)) safeSeat = 0;
    triggerEvent("OnPedExitingVehicleEx", ped, ped, vehicle, safeSeat);
});

addNetworkHandler("OnPedEnteredSphereEx", function (client, pedId, sphereId) {
    let ped = getElementFromId(pedId);
    if (!ped || ped.syncer != client) return;
    let sphere = getElementFromId(sphereId);
    if (sphere) triggerEvent("OnPedEnteredSphereEx", ped, ped, sphere);
});

addNetworkHandler("OnPedExitedSphereEx", function (client, pedId, sphereId) {
    let ped = getElementFromId(pedId);
    if (!ped || ped.syncer != client) return;
    let sphere = getElementFromId(sphereId);
    if (sphere) triggerEvent("OnPedExitedSphereEx", ped, ped, sphere);
});

addNetworkHandler("OnPedEnterSniperMode", function (client, pedId) {
    let ped = getElementFromId(pedId);
    if (ped && ped.syncer == client) triggerEvent("OnPedEnterSniperMode", ped, ped);
});

addNetworkHandler("OnPedExitSniperMode", function (client, pedId) {
    let ped = getElementFromId(pedId);
    if (ped && ped.syncer == client) triggerEvent("OnPedExitSniperMode", ped, ped);
});

addNetworkHandler("OnPedDeathEx", function (client, pedId) {
    let ped = getElementFromId(pedId);
    if (!ped || ped.syncer != client) return;

    triggerEvent("OnPedDeathEx", ped, ped);
    if (ped.isType(ELEMENT_PLAYER)) triggerEvent("OnPlayerDeathEx", client, client);
});

addNetworkHandler("OnPedChangeWeapon", function (client, pedId, newWeapon, oldWeapon) {
    let ped = getElementFromId(pedId);
    if (ped && ped.syncer == client) triggerEvent("OnPedChangeWeapon", ped, ped, newWeapon, oldWeapon);
});

addNetworkHandler("OnPedChangeAmmo", function (client, pedId, newAmmo, oldAmmo) {
    let ped = getElementFromId(pedId);
    if (ped && ped.syncer == client) triggerEvent("OnPedChangeAmmo", ped, ped, newAmmo, oldAmmo);
});

addNetworkHandler("OnPickupPickedUp", function (client, pedId, pickupId) {
    let ped = getElementFromId(pedId);
    if (!ped || ped.syncer != client) return;
    let pickup = getElementFromId(pickupId);
    if (pickup) triggerEvent("OnPickupPickedUp", ped, ped, pickup);
});

addNetworkHandler("OnVehicleHealthChanged", function (client, vehicleId, oldHealth, newHealth) {
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle || vehicle.syncer != client) return false;
    vehicle.setData("v.health", newHealth, true);
    triggerEvent("OnVehicleHealthChanged", vehicle, vehicle, oldHealth, newHealth);
});

addNetworkHandler("OnVehicleLightsChanged", function (client, vehicleId, state) {
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle || vehicle.syncer != client) return false;
    vehicle.setData("v.lights", state, true);
    triggerEvent("OnVehicleLightsChanged", vehicle, vehicle, state);
});

addNetworkHandler("OnVehicleSirenChanged", function (client, vehicleId, state) {
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle || vehicle.syncer != client) return false;
    vehicle.setData("v.siren", state, true);
    triggerEvent("OnVehicleSirenChanged", vehicle, vehicle, state);
});

addNetworkHandler("OnVehicleLockChanged", function (client, vehicleId, state) {
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle || vehicle.syncer != client) return false;
    vehicle.setData("v.locked", state, true);
    triggerEvent("OnVehicleLockChanged", vehicle, vehicle, state);
});

addNetworkHandler("OnVehicleTaxiLightChanged", function (client, vehicleId, state) {
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle || vehicle.syncer != client) return false;
    vehicle.setData("v.taxiLight", state, true);
    triggerEvent("OnVehicleTaxiLightChanged", vehicle, vehicle, state);
});

addNetworkHandler("OnVehicleHazardLightsChanged", function (client, vehicleId, state) {
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle || vehicle.syncer != client) return false;
    vehicle.setData("v.hazardLights", state, true);
    triggerEvent("OnVehicleHazardLightsChanged", vehicle, vehicle, state);
});

addNetworkHandler("OnVehicleInteriorLightChanged", function (client, vehicleId, state) {
    let vehicle = getElementFromId(vehicleId);
    if (!vehicle || vehicle.syncer != client) return false;
    vehicle.setData("v.interiorLight", state, true);
    triggerEvent("OnVehicleInteriorLightChanged", vehicle, vehicle, state);
});

addNetworkHandler("OnPlayerMapLoaded", function (client, mapName) {
    triggerEvent("OnPlayerMapLoaded", client, client, mapName);
});
