try { console.log("[vm10k] server loaded - mission entity relay active (/msync)."); } catch (e) {}

const DB_FILE = 'PlayerStats.xml';
const TEMP_FILE = 'PlayerStats_TEMP.xml';
let playerDB = {};
let dbLoadedSuccessfully = false;

function bytesToString(buf) {
    if (typeof buf === "string") return buf;

    let bytes;
    try {
        bytes = (buf instanceof Uint8Array) ? buf : new Uint8Array(buf || []);
    } catch (e) {
        return "";
    }

    let out = "";
    let chunkSize = 8192;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        let end = Math.min(i + chunkSize, bytes.length);
        let chunk = [];
        for (let j = i; j < end; j++) chunk.push(bytes[j]);
        out += String.fromCharCode.apply(null, chunk);
    }
    return out;
}

function readTextFileSafe(name) {
    try {
        if (typeof fileExists === "function" && !fileExists(name)) return null;

        if (typeof loadTextFile === "function") {
            let text = loadTextFile(name);
            if (typeof text === "string" && text.length > 0) return text;
        }

        let file = openFile(name, false);
        if (!file) return null;
        let len = file.length;
        let data = file.readBytes(len);
        file.close();
        return bytesToString(data);
    } catch (e) {
        console.log(`[DB ERROR] Could not read "${name}": ${e}`);
        return null;
    }
}

function writeTextFileSafe(name, text) {
    try {
        if (typeof saveTextFile === "function") {
            saveTextFile(name, text);
            return true;
        }

        let file = openFile(name, true);
        if (!file) return false;
        if (typeof file.truncate === "function") file.truncate(0);
        if (typeof file.writeString === "function") file.writeString(text);
        file.close();
        return true;
    } catch (e) {
        console.log(`[DB ERROR] Could not write "${name}": ${e}`);
        return false;
    }
}

function loadDatabase() {
    try {
        console.log(`[DB] Attempting to open file: "${DB_FILE}"`);
        let text = readTextFileSafe(DB_FILE);

        if (!text) {
            let tempText = readTextFileSafe(TEMP_FILE);
            if (tempText) {
                console.log(`[DB] "${DB_FILE}" was missing or empty - recovering from "${TEMP_FILE}".`);
                text = tempText;
            }
        }

        if (text) {
            let str = String(text).replace(/^\uFEFF/, '').replace(/\u0000/g, '').trim();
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
                        if (isNaN(wallet)) wallet = 0;
                        if (isNaN(skin)) skin = -1;
                        let weaponsStr = weaponsMatch ? weaponsMatch[1] : "";

                        let inventory = [];
                        if (weaponsStr) {
                            let parts = weaponsStr.split(";");
                            parts.forEach(p => {
                                let pair = p.split(",");
                                if (pair.length === 2) {
                                    let wepId = parseInt(pair[0]);
                                    let wepAmmo = parseInt(pair[1]);
                                    if (!isNaN(wepId) && !isNaN(wepAmmo)) inventory.push({ id: wepId, ammo: wepAmmo });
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
            console.log(`[DB SUCCESS] Loaded XML records: ${Object.keys(playerDB).length}`);
        } else {
            playerDB = {};
            dbLoadedSuccessfully = true;
            console.log(`[DB] Fresh database will be created on save.`);
        }
    } catch (e) {
        console.log("[DB ERROR] Failed to load XML database: " + e);
        dbLoadedSuccessfully = false;
    }
}
loadDatabase();

function saveDatabase() {
    if (!dbLoadedSuccessfully) return;
    try {
        let xmlLines = [
            "<!-- SHIELD_PADDING_SHIELD_PADDING_SHIELD_PADDING_SHIELD_PADDING_SHIELD_PADDING_SHIELD -->",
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

        writeTextFileSafe(TEMP_FILE, output);
        writeTextFileSafe(DB_FILE, output);
    } catch (e) {
        console.log(`[DB ERROR] Failed to save XML database: ${e}`);
    }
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

function getRandomSkin() {
    let ranges = {
        1: { min: 0, max: 126 },
        2: { min: 11, max: 106 },
        3: { min: 7, max: 299 }
    };
    let currentGame = (typeof server !== "undefined" && server.game) ? server.game : 2;
    let r = ranges[currentGame] || { min: 11, max: 106 };
    return Math.floor(Math.random() * (r.max - r.min + 1)) + r.min;
}

function ensurePlayer(client) {
    if (!client || !client.name) return null;

    let key = client.name.toLowerCase();
    if (!playerDB[key] || typeof playerDB[key] !== "object") {
        playerDB[key] = { name: client.name, wallet: 0, inventory: [], skin: -1 };
    }
    let parsedSkin = parseInt(playerDB[key].skin);
    if (isNaN(parsedSkin) || parsedSkin < 0 || parsedSkin > 187) {
        playerDB[key].skin = getRandomSkin();
    } else {
        playerDB[key].skin = parsedSkin;
    }
    if (!Array.isArray(playerDB[key].inventory)) playerDB[key].inventory = [];
    if (typeof playerDB[key].wallet !== "number" || !isFinite(playerDB[key].wallet)) playerDB[key].wallet = 0;
    return playerDB[key];
}

function getSafeSpawnSkin(client) {
    let pData = ensurePlayer(client);
    if (!pData) return 0;
    return (pData.skin >= 0 && pData.skin <= 7) ? pData.skin : 0;
}

const GENERAL_SPAWNS = [
    { pos: new Vec3(-247.606, -491.519, 11.201), heading: 0 },
    { pos: new Vec3(565.498, 530.397, 12.050), heading: 1.647 },
    { pos: new Vec3(24.930, 1141.768, 19.581), heading: 2.643 },
    { pos: new Vec3(-559.075, 1167.843, 11.338), heading: 2.582 },
    { pos: new Vec3(-1240.847, 7.037, 11.451), heading: -1.550 },
    { pos: new Vec3(-849.736, -86.933, 11.103), heading: -2.715 },
    { pos: new Vec3(-996.861, -685.856, 11.774), heading: 0.203 },
    { pos: new Vec3(-1224.589, -1243.021, 14.867), heading: -0.305 },
    { pos: new Vec3(-777.170, -1502.394, 11.600), heading: -0.391 },
    { pos: new Vec3(150.182, -1539.415, 11.071), heading: -2.090 },
    { pos: new Vec3(333.182, -862.165, 11.071), heading: -1.919 },
    { pos: new Vec3(-378.694, -546.364, 17.283), heading: 0.027 },
    { pos: new Vec3(100.590, 253.036, 21.771), heading: -2.725 },
    { pos: new Vec3(150.222, -1539.932, 11.071), heading: -2.090 },
    { pos: new Vec3(151.060, -1540.001, 11.071), heading: -2.090 }
];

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

function getDistance3D(v1, v2) {
    let dx = v1.x - v2.x;
    let dy = v1.y - v2.y;
    let dz = v1.z - v2.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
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

addEventHandler("onPlayerJoin", function(event, client) {
    if (!client) return;
    ensurePlayer(client);
    wipeAllPlayerVehicles(client.name);
    message(`${client.name} joined the server.`, 0x00FF00FF);
});

addNetworkHandler("c_requestSpawn", (client) => {
    if (!client) return;
    if (client.player) return;
    let skinId = getSafeSpawnSkin(client);

    let spawnData = GENERAL_SPAWNS[14];
    spawnPlayer(client, spawnData.pos, spawnData.heading, skinId);

    if (client.player) {
        client.player.dimension = 0;
        client.player.interior = 0;
    }
    fadeCamera(client, true, 1.0);
    triggerNetworkEvent("c_forceUnlockControl", client);
    console.log(`[SPAWN] Ready handshake spawn complete for ${client.name} (Dim 0, Int 0, base skin ${skinId})`);
});

addCommandHandler("spawn", (cmd, params, client) => {
    if (!client) return;
    let skinId = getSafeSpawnSkin(client);
    let spawnData = GENERAL_SPAWNS[14];
    spawnPlayer(client, spawnData.pos, spawnData.heading, skinId);

    if (client.player) {
        client.player.dimension = 0;
        client.player.interior = 0;
    }
    fadeCamera(client, true, 1.0);
    triggerNetworkEvent("c_forceUnlockControl", client);
    messageClient("You have been respawned.", client, 0x00FF00FF);
});

addEventHandler("onPedSpawn", function(event, ped) {
    if (!ped.isType(ELEMENT_PLAYER)) return;
    let client = getClientFromPlayerElement(ped);
    if (!client) return;

    let pData = ensurePlayer(client);
    if (!pData) return;

    triggerNetworkEvent("c_forceUnlockControl", client);

    setTimeout(() => {
        if (!clientIsHere(client) || !client.player) return;
        triggerNetworkEvent("c_set100Percent", client);
        triggerNetworkEvent("c_setHealth", client, 100.0, 100.0);
        triggerNetworkEvent("setMoney", client, pData.wallet);
        triggerNetworkEvent("c_syncWeps", client, JSON.stringify(pData.inventory));
        if (pData.skin > 7 && pData.skin <= 187) {
            triggerNetworkEvent("c_loadSkin", client, pData.skin);
        }
        triggerNetworkEvent("c_showHelp", client, 1);

        setTimeout(() => {
            if (clientIsHere(client) && client.player) triggerNetworkEvent("c_showHelp", client, 2);
        }, 6000);
    }, 1500);
});

addNetworkHandler("s_applySavedSkin", (client) => {
    if (!client || !client.player) return;
    let pData = ensurePlayer(client);
    if (!pData || pData.skin < 0 || pData.skin > 187) return;
    try { client.player.modelIndex = pData.skin; } catch (e) {}
});

addEventHandler("onPedWasted", function(event, ped) {
    if (!ped.isType(ELEMENT_PLAYER)) return;
    let client = getClientFromPlayerElement(ped);
    if (!client) return;

    let deathPos = ped.position;
    message(`${client.name} died.`, 0xFF0000FF);
    triggerNetworkEvent("c_resetWanted", client);
    wipeAllPlayerVehicles(client.name);
    setTimeout(() => {
        if (clientIsHere(client)) {
            let spawnData = getNearestSpawn(deathPos);
            let skinId = getSafeSpawnSkin(client);

            spawnPlayer(client, spawnData.pos, spawnData.heading, skinId);

            if (client.player) {
                client.player.dimension = 0;
                client.player.interior = 0;
            }
            fadeCamera(client, true, 1.0);
            triggerNetworkEvent("c_forceUnlockControl", client);
        }
    }, 2500);
});

addEventHandler("onPlayerQuit", function(event, client, quitReason) {
    if (!client) return;

    let sData = getMissionSession(client);
    if (sData) {
        if (sData.isLeader) sData.session.cancel(true);
        else sData.session.removeTeammate(client, true);
    }

    wipeAllPlayerVehicles(client.name);
    playerTempVehicles.delete(client.name.toLowerCase());
    activeClientsMap.delete(client.index);

    saveDatabase();
});

const WEAPON_MAP = {
    "fist":0, "brass":1, "screwdriver":2, "golfclub":3, "nightstick":4, "knife":5, "bat":6, "hammer":7, "cleaver":8, "machete":9, "katana":10, "chainsaw":11,
    "grenade":12, "teargas":14, "molotov":15, "colt":17, "colt45":17, "python":18, "shotgun":19, "spaz":20, "stubby":21,
    "tec9":22, "uzi":23, "mac10":24, "silenced":24, "mp5":25, "m4":26, "ruger":27, "sniper":28, "laser":29, "rpg":30,
    "flamethrower":31, "m60":32, "minigun":33
};

addCommandHandler("wep", (cmd, params, client) => {
    if (!client || !client.player) return;
    let pData = ensurePlayer(client);
    if (!pData) return;

    let args = (params || "").trim().split(/\s+/);
    if (!args[0]) return messageClient("Usage: /wep [Name/ID] [Ammo]", client, 0xFF0000FF);

    let wepInput = args[0].toLowerCase();
    let wepId = WEAPON_MAP[wepInput] !== undefined ? WEAPON_MAP[wepInput] : parseInt(wepInput);
    let ammo = parseInt(args[1]);
    if (isNaN(ammo) || ammo < 0) ammo = 4000;

    if (isNaN(wepId) || wepId < 0 || wepId > 33) return messageClient("Invalid weapon name or ID.", client, 0xFF0000FF);

    triggerNetworkEvent("c_giveWep", client, wepId, ammo);

    let existing = pData.inventory.find(w => w.id === wepId);
    if (existing) existing.ammo += ammo;
    else pData.inventory.push({ id: wepId, ammo: ammo });

    messageClient(`Given weapon ID ${wepId} with ${ammo} ammo.`, client, 0x00FF00FF);
});

addCommandHandler("removewep", (cmd, params, client) => {
    if (!client || !client.player) return;
    let pData = ensurePlayer(client);
    if (!pData) return;

    let wepId = parseInt(params);
    if (isNaN(wepId)) return messageClient("Usage: /removewep [ID]", client, 0xFF0000FF);

    pData.inventory = pData.inventory.filter(w => w.id !== wepId);
    triggerNetworkEvent("c_syncWeps", client, JSON.stringify(pData.inventory));
    messageClient(`Removed weapon ${wepId}.`, client, 0x00FF00FF);
});

addCommandHandler("clearweps", (cmd, params, client) => {
    if (!client || !client.player) return;
    let pData = ensurePlayer(client);
    if (!pData) return;

    pData.inventory = [];
    triggerNetworkEvent("c_clearWeps", client);
    messageClient("Cleared all weapons.", client, 0x00FF00FF);
});

addCommandHandler("skin", (cmd, params, client) => {
    if (!client || !client.player) return;
    let pData = ensurePlayer(client);
    if (!pData) return;

    let skinId = parseInt(params);
    if (isNaN(skinId) || skinId < 0 || skinId > 187) return messageClient("Usage: /skin [0-187]", client, 0xFF0000FF);

    pData.skin = skinId;
    if (skinId <= 7) {
        try { client.player.modelIndex = skinId; } catch (e) {}
    } else {
        triggerNetworkEvent("c_loadSkin", client, skinId);
    }
    messageClient(`Skin changed to ${skinId} and saved!`, client, 0x00FF00FF);
});

addCommandHandler("money", (cmd, params, client) => {
    if (!client || !client.player) return;
    let pData = ensurePlayer(client);
    if (!pData) return;

    let amount = parseInt(params);
    if (isNaN(amount)) return messageClient("Usage: /money [amount]", client, 0xFF0000FF);

    pData.wallet = amount;
    triggerNetworkEvent("setMoney", client, amount);
});

addCommandHandler("givemoney", (cmd, params, client) => {
    if (!client || !client.player) return;
    let pData = ensurePlayer(client);
    if (!pData) return;

    let amount = parseInt(params);
    if (isNaN(amount)) return messageClient("Usage: /givemoney [amount]", client, 0xFF0000FF);

    pData.wallet += amount;
    triggerNetworkEvent("setMoney", client, pData.wallet);
});

addCommandHandler("hp", (cmd, params, client) => {
    if (!client || !client.player) return;
    let amount = parseInt(params); if (isNaN(amount)) amount = 250;
    triggerNetworkEvent("c_setHealth", client, amount, client.player.armour);
    messageClient(`Health set to ${amount}.`, client, 0x00FF00FF);
});

addCommandHandler("health", (cmd, params, client) => {
    if (!client || !client.player) return;
    let amount = parseInt(params); if (isNaN(amount)) amount = 250;
    triggerNetworkEvent("c_setHealth", client, amount, client.player.armour);
});

addCommandHandler("armor", (cmd, params, client) => {
    if (!client || !client.player) return;
    let amount = parseInt(params); if (isNaN(amount)) amount = 250;
    triggerNetworkEvent("c_setHealth", client, client.player.health, amount);
});

addCommandHandler("armour", (cmd, params, client) => {
    if (!client || !client.player) return;
    let amount = parseInt(params); if (isNaN(amount)) amount = 250;
    triggerNetworkEvent("c_setHealth", client, client.player.health, amount);
});

addCommandHandler("goto", (cmd, params, client) => {
    if (!client || !client.player) return;
    let target = findPlayer(params);
    if (!target || !target.player) return messageClient("Player not found or not spawned.", client, 0xFF0000FF);

    let sData = getMissionSession(target);
    if (sData) {
        let anims = MISSION_ANIMATIONS[sData.session.missionId] || [];
        if (anims.length > 0) {
            triggerNetworkEvent("c_missionAnims", client, anims, true);
        }
    }

    let tarPos = target.player.position;
    client.player.position = new Vec3(tarPos.x + 2.0, tarPos.y + 2.0, tarPos.z);
    client.player.interior = target.player.interior;
    client.player.dimension = target.player.dimension;
    message(`${client.name} teleported to ${target.name}`, 0xFFFF00FF);
});

const VC_VEHICLES = [
    "landstalker", "idaho", "stinger", "linerunner", "perennial", "sentinel", "rio", "firetruck", "trashmaster", "stretch",
    "manana", "infernus", "voodoo", "pony", "mule", "cheetah", "ambulance", "fbiwashington", "moonbeam", "esperanto",
    "taxi", "washington", "bobcat", "mrwhoopee", "bfinjection", "hunter", "police", "enforcer", "securicar", "banshee",
    "predator", "bus", "rhino", "barracks", "cubanhermes", "helicopter", "angel", "coach", "cabbie", "stallion",
    "rumpo", "rcbandit", "romero", "packer", "sentinelxs", "admiral", "squalo", "seasparrow", "pizzaboy", "gangburrito",
    "airtrain", "deaddodo", "speeder", "reefer", "tropic", "flatbed", "yankee", "caddy", "zebracab", "topfun",
    "skimmer", "pcj600", "faggio", "freeway", "rcbaron", "rcraider", "glendale", "oceanic", "sanchez", "sparrow",
    "patriot", "lovefist", "coastguard", "dinghy", "hermes", "sabre", "sabreturbo", "phoenix", "walton", "regina",
    "comet", "deluxo", "burrito", "spand", "marquis", "baggage", "kaufman", "maverick", "vcn", "rancher",
    "fbirancher", "virgo", "greenwood", "jetmax", "hotring", "sandking", "blista", "policemaverick", "boxville", "benson",
    "mesa", "rcgoblin", "hotring2", "hotring3", "bloodring", "bloodring2", "cheetahfbi"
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
    if (!client || !client.player) return;
    if (!params) return messageClient("Usage: /veh [Name/ID]", client, 0xFF0000FF);

    let nameInput = params.toLowerCase().replace(/[^a-z0-9]/g, "");
    let index = nameInput.length > 0 ? VC_VEHICLES.findIndex(v => v.includes(nameInput)) : -1;
    let model = index !== -1 ? (index + 130) : parseInt(params);

    if (isNaN(model) || model < 130 || model > 236) {
        return messageClient("Invalid vehicle name or ID.", client, 0xFF0000FF);
    }

    let pPos = client.player.position;
    let veh = null;
    try {
        veh = gta.createVehicle(model, new Vec3(pPos.x + 3.0, pPos.y, pPos.z + 1.0));
    } catch (e) {
        veh = null;
    }
    if (!veh || typeof veh.id !== "number") {
        return messageClient("Could not create that vehicle.", client, 0xFF0000FF);
    }

    let key = client.name.toLowerCase();
    if (!playerTempVehicles.has(key)) playerTempVehicles.set(key, []);
    playerTempVehicles.get(key).push(veh.id);

    try { client.player.warpIntoVehicle(veh, 0); } catch (e) {}

    let vehName = VC_VEHICLES[model - 130] ? VC_VEHICLES[model - 130].toUpperCase() : "VEHICLE";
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
        messageClient("All temporary vehicles cleared.", client, 0xFFFF00FF);
    }
});

addCommandHandler("selfdrive", (cmd, params, client) => {
    if (!client || !client.player || !client.player.vehicle) return messageClient("Must be in a vehicle.", client, 0xFF0000FF);
    let args = (params || "").trim().split(/\s+/);
    let x = parseFloat(args[0]), y = parseFloat(args[1]), z = parseFloat(args[2]);
    triggerNetworkEvent("c_selfdrive", client, x, y, z);
    message(`${client.name} engaged autopilot.`, 0x00FF00FF);
});

addCommandHandler("wanted", (cmd, params, client) => {
    if (!client || !client.player) return;

    let args = (params || "").trim().split(/\s+/);
    let level = parseInt(args[0]);
    if (isNaN(level) || level < 0) level = 0;
    if (level > 6) level = 6;

    let target = args[1] ? findPlayer(args[1]) : client;
    if (!target || !target.player) return messageClient("Player not found or not spawned.", client, 0xFF0000FF);

    triggerNetworkEvent("c_setWanted", target, level);
    messageClient(`Wanted level set to ${level} for ${target.name}.`, client, 0x00FF00FF);
});

addCommandHandler("fix", (cmd, params, client) => {
    if (client && client.player && client.player.vehicle) {
        try { client.player.vehicle.fix(); } catch (e) {}
    }
});

addCommandHandler("flip", (cmd, params, client) => {
    if (client && client.player && client.player.vehicle) {
        try {
            let veh = client.player.vehicle;
            veh.turnVelocity = new Vec3(0, 0, 0);
            veh.setRotation(new Vec3(0, 0, veh.heading));
        } catch (e) {}
    }
});

addCommandHandler("kill", (cmd, params, client) => {
    if (!client || !client.player) return;
    triggerNetworkEvent("c_setHealth", client, 0.0, 0.0);
});

addCommandHandler("eject", (cmd, params, client) => {
    if (!client || !client.player) return;
    let target = findPlayer(params);
    if (!target || !target.player || !target.player.vehicle) return messageClient("Invalid target.", client, 0xFF0000FF);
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

const MISSION_ANIMATIONS = {
    6: ['riot'],
    7: ['riot']
};

const MISSION_TARGETS = {
    16: { name: 'Lances Health:', modelId: 116 },
    17: { name: 'Kens Health:', modelId: 109 },
    18: { name: 'Diazs Health:', modelId: 107 },
    19: { name: 'Mercedes Health:', modelId: 117 },
    20: { name: 'Cortezs Health:', modelId: 122 },
    24: [
        { name: 'Hilarys Health:', modelId: 125, allowDeath: true },
        { name: 'Cams Health:', modelId: 128 },
        { name: 'Phils Health:', modelId: 130 }
    ],
    25: { name: 'Kent Pauls Health:', modelId: 186 },
    26: { name: 'Candy Suxx Health:', modelId: 110 },
    27: { name: 'Hilarys Health:', modelId: 111 },
    50: { name: 'Sonnys Health:', modelId: 115 },
    51: { name: 'Traitors Health:', modelId: 154 }
};

class MissionSession {
    constructor(leader, teammates, missionId) {
        this.leader = leader;
        this.teammates = teammates;
        this.missionId = missionId;
        this.active = false;
        this.pollTimer = null;
        this.vipSpawned = false;
    }

    start() {
        this.active = true;
        msyncEnd(this);
        this.leader.setData("mission", this);
        activeMissions.push(this);

        let mateNames = this.teammates.map(t => t.name).join(", ");
        let startMsg = mateNames.length > 0
            ? `${this.leader.name} started Mission ${this.missionId} with ${mateNames}.`
            : `${this.leader.name} started Mission ${this.missionId}.`;
        message(startMsg, 0xFFFF00FF);

        let anims = MISSION_ANIMATIONS[this.missionId] || [];
        this.teammates.forEach(t => triggerNetworkEvent("c_missionAnims", t, anims, true));

        triggerNetworkEvent("c_startMission", this.leader, this.missionId);
        triggerNetworkEvent("c_giveWep", this.leader, 23, 1000);

        this.teammates.forEach(t => {
            fadeCamera(t, false, 2.0);
            messageClient("Waiting for leader's cutscene...", t, 0x00FF00FF);
        });

        if (this.teammates.length > 0) {
            setTimeout(() => {
                if (!this.active || !clientIsHere(this.leader) || !this.leader.player) return;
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
                            if (!this.active || !clientIsHere(t) || !t.player) return;

                            t.player.position = new Vec3(pos.x + (2 * (i + 1)), pos.y + 2, pos.z + 1);
                            t.player.interior = this.leader.player.interior;
                            t.player.dimension = this.leader.player.dimension;

                            triggerNetworkEvent("c_giveWep", t, 23, 1000);
                            fadeCamera(t, true, 2.0);

                            let vip = MISSION_TARGETS[this.missionId];
                            if (vip) {
                                let title = Array.isArray(vip) ? "Robbery Team" : vip.name;
                                let modelPayload = Array.isArray(vip) ? JSON.stringify(vip.map(v => v.modelId)) : vip.modelId;
                                triggerNetworkEvent("c_syncVip", t, title, modelPayload);
                            }
                            triggerNetworkEvent("c_forceUnlockControl", t);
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
        if (!this.leader || !clientIsHere(this.leader) || !this.leader.player || this.leader.player.health <= 0) {
            return this.fail("The leader died or disconnected!");
        }

        let targetData = MISSION_TARGETS[this.missionId];
        if (targetData) {
            let vips = Array.isArray(targetData) ? targetData : [targetData];
            let peds = safeGetPeds();
            let anyVipDead = false;
            let anyVipFound = false;

            vips.forEach(vip => {
                let vipAlive = false;
                let vipFoundInWorld = false;

                for (let p of peds) {
                    if (!p || p.isType(ELEMENT_PLAYER)) continue;
                    if (p.modelIndex === vip.modelId) {
                        vipFoundInWorld = true;
                        if (p.health > 0) vipAlive = true;
                    }
                }

                if (vipFoundInWorld) {
                    anyVipFound = true;
                    if (!vipAlive && !vip.allowDeath) anyVipDead = true;
                }
            });

            if (anyVipFound && !this.vipSpawned) this.vipSpawned = true;
            if (this.vipSpawned && anyVipDead) return this.fail("A team member died or objective was lost!");
        }
    }

    fail(reason) {
        this.active = false;
        if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
        activeMissions = activeMissions.filter(s => s !== this);
        msyncEnd(this);

        try { if (this.leader) this.leader.setData("mission", null); } catch (e) {}
        message(`Mission Failed: ${reason}`, 0xFF0000FF);

        this.teammates.forEach(t => {
            try {
                if (clientIsHere(t) && t.player) {
                    fadeCamera(t, true, 1.0);
                    triggerNetworkEvent("c_missionEnd", t, false, 0);
                }
            } catch (e) {}
        });

        try {
            if (clientIsHere(this.leader) && this.leader.player) {
                fadeCamera(this.leader, true, 1.0);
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

                    let mateKey = t.name.toLowerCase();
                    if (playerDB[mateKey]) {
                        playerDB[mateKey].wallet += reward;
                        triggerNetworkEvent("setMoney", t, playerDB[mateKey].wallet);
                    }
                }
            } catch (e) {}
        });

        try {
            if (this.leader && clientIsHere(this.leader) && this.leader.player) {
                triggerNetworkEvent("c_missionEnd", this.leader, true, reward);
                let leadKey = this.leader.name.toLowerCase();
                if (playerDB[leadKey]) {
                    playerDB[leadKey].wallet += reward;
                    triggerNetworkEvent("setMoney", this.leader, playerDB[leadKey].wallet);
                }
            }
        } catch (e) {}
    }

    cancel(silent) {
        this.active = false;
        if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
        activeMissions = activeMissions.filter(s => s !== this);
        msyncEnd(this);

        try { if (this.leader) this.leader.setData("mission", null); } catch (e) {}
        if (!silent && clientIsHere(this.leader)) {
            message(`${this.leader.name} cancelled their mission.`, 0xFFFF00FF);
        }

        this.teammates.forEach(t => {
            try {
                if (clientIsHere(t) && t.player) {
                    fadeCamera(t, true, 1.0);
                    triggerNetworkEvent("c_missionEnd", t, false, 0);
                }
            } catch (e) {}
        });

        try {
            if (clientIsHere(this.leader) && this.leader.player) {
                fadeCamera(this.leader, true, 1.0);
                triggerNetworkEvent("c_missionEnd", this.leader, false, 0);
            }
        } catch (e) {}
    }

    removeTeammate(client, silent) {
        this.teammates = this.teammates.filter(t => t !== client);
        if (silent) return;

        try {
            if (clientIsHere(client) && client.player) {
                fadeCamera(client, true, 1.0);
                triggerNetworkEvent("c_missionEnd", client, false, 0);
                messageClient("You left the mission.", client, 0xFFFF00FF);
            }
        } catch (e) {}
    }
}

addCommandHandler("mission", (cmd, params, client) => {
    if (getMissionSession(client)) return messageClient("You are already on a mission.", client, 0xFF0000FF);

    let args = (params || "").trim().split(/\s+/);
    let id = parseInt(args[0]);
    if (isNaN(id) || id <= 0) return messageClient("Usage: /mission [ID] [Player1] [Player2]...", client, 0xFF0000FF);

    let mates = [];
    for (let i = 1; i < args.length; i++) {
        let t = findPlayer(args[i]);
        if (t && t !== client) {
            if (getMissionSession(t)) return messageClient(`${t.name} is already busy on another mission!`, client, 0xFF0000FF);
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
        return messageClient("You are not on a mission.", client, 0xFF0000FF);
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
    if (!sData) return messageClient(`${target.name} is not on a mission.`, client, 0xFFFF00FF);

    let s = sData.session;
    let teammateNames = s.teammates.map(t => t.name).join(", ") || "None";
    messageClient(`[MISSION] Leader: ${s.leader.name} | Mission: ${s.missionId} | Crew: ${teammateNames}`, client, 0xFFFF00FF);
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
const MSYNC_COORD_LIMIT = 6000.0;
const MSYNC_HEIGHT_LIMIT = 2000.0;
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
    let peds = safeGetPeds();
    if (!peds) return;

    let isMissionActive = (activeMissions.length > 0);

    if (!isMissionActive) {
        if (activeVipBlips.size > 0) {
            activeVipBlips.forEach(blip => {
                try { destroyElement(blip); } catch (e) {}
            });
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
                let blip = gta.createBlipAttachedTo(ped, 0, 2, 0xFFFFFFFF, true, false);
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
            try { destroyElement(blip); } catch (e) {}
            activeVipBlips.delete(pedId);
        }
    });
}, 1000);

setInterval(() => {
    let clients = getClients();

    clients.forEach(client => {
        if (!client || !client.player) return;
        if (getMissionSession(client) !== null) return;

        let closestMission = null;
        let minDistance = 150.0;

        for (let m of activeMissions) {
            if (!m.leader || !m.leader.player) continue;
            let dist = getDistance3D(client.player.position, m.leader.player.position);
            if (dist < minDistance) {
                minDistance = dist;
                closestMission = m;
            }
        }

        let currentlyStreamed = client.getData("streamedAnims");

        if (closestMission) {
            let targetMissionId = closestMission.missionId;
            if (currentlyStreamed !== targetMissionId) {
                if (currentlyStreamed !== null && currentlyStreamed !== undefined) {
                    let oldAnims = MISSION_ANIMATIONS[currentlyStreamed] || [];
                    if (oldAnims.length > 0) {
                        triggerNetworkEvent("c_missionAnims", client, oldAnims, false);
                    }
                }

                let newAnims = MISSION_ANIMATIONS[targetMissionId] || [];
                if (newAnims.length > 0) {
                    triggerNetworkEvent("c_missionAnims", client, newAnims, true);
                }
                client.setData("streamedAnims", targetMissionId);
            }
        } else {
            if (currentlyStreamed !== null && currentlyStreamed !== undefined) {
                let oldAnims = MISSION_ANIMATIONS[currentlyStreamed] || [];
                if (oldAnims.length > 0) {
                    triggerNetworkEvent("c_missionAnims", client, oldAnims, false);
                }
                client.setData("streamedAnims", null);
            }
        }
    });
}, 2000);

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

        let payload = JSON.stringify(list);
        for (let c of clients) {
            if (c) triggerNetworkEvent("c_syncPlayerBlips", c, payload);
        }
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
                let skinId = getSafeSpawnSkin(client);
                let spawnData = GENERAL_SPAWNS[14];
                spawnPlayer(client, spawnData.pos, spawnData.heading, skinId);
                if (client.player) {
                    client.player.dimension = 0;
                    client.player.interior = 0;
                }
                fadeCamera(client, true, 1.0);
                triggerNetworkEvent("c_forceUnlockControl", client);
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
    let clients = getClients();
    let liveIndexes = new Set();

    clients.forEach(c => {
        liveIndexes.add(c.index);
        let lastBeat = activeClientsMap.get(c.index) || 0;
        if (now - lastBeat < 3500) activeList.push(c.index);
    });

    activeClientsMap.forEach((value, index) => {
        if (!liveIndexes.has(index)) activeClientsMap.delete(index);
    });

    let payload = JSON.stringify(activeList);
    clients.forEach(c => {
        if (c) triggerNetworkEvent("s_activeClients", c, payload);
    });
}, 2000);

addCommandHandler("set100", (cmd, params, client) => {
    if (!client || !client.player) return;
    triggerNetworkEvent("c_set100Percent", client);
    messageClient("Triggered 100% completion script on your client.", client, 0x00FF00FF);
});

addEvent("OnPedEnteredSphereEx", 2);
addEvent("OnPedExitedSphereEx", 2);
addEvent("OnPedEnteredVehicleEx", 3);
addEvent("OnPedExitedVehicleEx", 1);
addEvent("OnPedEnteringVehicleEx", 3);
addEvent("OnPedExitingVehicleEx", 3);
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
