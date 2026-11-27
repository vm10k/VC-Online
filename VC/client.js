try { console.log("[vm10k] client loaded - mission pickup/marker/blip relay active (type /msync in chat to probe it)."); } catch (e) {}

let isPassengerGEnabled = false; 

let localWallet = 0;
let isLeaderOnMission = false;

addNetworkHandler("setMoney", (amount) => {
    localWallet = amount;
    if (localPlayer) localPlayer.money = amount;
});

addNetworkHandler("c_msg", (msg) => {
    if (typeof gta.smallMessage === 'function') gta.smallMessage(msg, 3000, 1);
});

addNetworkHandler("c_forceUnlockControl", () => {
    try {
        if (typeof natives.SET_PLAYER_CONTROL === 'function') {
            natives.SET_PLAYER_CONTROL(0, 1);
        }
        if (typeof natives.RESTORE_CAMERA_JUMPCUT === 'function') {
            natives.RESTORE_CAMERA_JUMPCUT();
        }
        if (typeof natives.SET_CAMERA_BEHIND_PLAYER === 'function') {
            natives.SET_CAMERA_BEHIND_PLAYER();
        }
    } catch(e) {}
});

const VC_MAX_WEAPON_ID = 33;

function isKnownWeaponId(id) {
    return typeof id === "number" && !isNaN(id) && id >= 0 && id <= VC_MAX_WEAPON_ID;
}

addNetworkHandler("c_syncWeps", function(inventoryStr) {
    if (!localPlayer) return;

    try { localPlayer.clearWeapons(); } catch(e) {}
    try {
        let inventory = JSON.parse(inventoryStr);
        if (!Array.isArray(inventory)) return;
        inventory.forEach(w => {
            if (!w || !isKnownWeaponId(w.id)) return;
            let ammo = parseInt(w.ammo);
            if (isNaN(ammo) || ammo < 0) return;
            localPlayer.giveWeapon(w.id, ammo, true);
        });
    } catch(e) {}
});

addNetworkHandler("c_giveWep", function(wepId, ammo) {
    if (!localPlayer || !isKnownWeaponId(wepId)) return;
    let safeAmmo = parseInt(ammo);
    if (isNaN(safeAmmo) || safeAmmo < 0) safeAmmo = 1000;
    try { localPlayer.giveWeapon(wepId, safeAmmo, true); } catch(e) {}
});

addNetworkHandler("c_clearWeps", function() {
    if (localPlayer) {
        try { localPlayer.clearWeapons(); } catch(e) {}
    }
});

addNetworkHandler("c_setHealth", function(hp, armor) {
    if (!localPlayer) return;
    try { localPlayer.health = hp; } catch(e) {}
    try { localPlayer.armour = armor; } catch(e) {}
});

setInterval(() => {
    try {
        if (localPlayer && localPlayer.wantedLevel > 0) {
            localPlayer.wantedLevel = 0;
        }
    } catch(e) {}
}, 100);

addNetworkHandler("c_setWanted", (level) => {
    try {
        if (localPlayer) localPlayer.wantedLevel = 0;
    } catch(e) {}
});

addNetworkHandler("c_resetWanted", () => {
    try {
        if (localPlayer) localPlayer.wantedLevel = 0;
    } catch(e) {}
});

try {
    if (typeof gta.setCustomText === 'function') {
        gta.setCustomText("VM_1", "Dont forget to join our discord!");
        gta.setCustomText("VM_2", "Dont forget to /exit and join back when download is finished!");
    }
} catch(e) {}

addNetworkHandler("c_showHelp", function(type) {
    try {
        natives.USE_TEXT_COMMANDS(1);
        if (type === 1) natives.PRINT_HELP("VM_1");
        if (type === 2) natives.PRINT_HELP("VM_2");
    } catch(e) {
        if (type === 1) gta.smallMessage("Dont forget to join our discord!", 5000, 1);
        if (type === 2) gta.smallMessage("Dont forget to reconnect when download is finished!", 5000, 1);
    }
});

let mHud = {
    active: false,
    title: "",
    modelId: -1,
    currentHp: 100,
    maxHp: 100,
    font: null,
    isRemote: false
};

try { mHud.font = lucasFont.createDefaultFont(28.0, 'Pricedown'); } catch (e) {}

addNetworkHandler("c_syncVip", (title, modelId) => {
    mHud.title = title;
    try {
        mHud.modelId = JSON.parse(modelId);
    } catch(e) {
        mHud.modelId = modelId; 
    }
    mHud.active = true;
    mHud.isRemote = false; 
});

addNetworkHandler("c_missionEnd", (passed, reward) => {
    mHud.active = false;
    mHud.isRemote = false;
    mHud.modelId = -1;
    mHud.currentHp = 100;
    mHud.maxHp = 100;
    
    let wasLeader = (isLeaderOnMission !== false);
    isLeaderOnMission = false;
    msyncClearRelayed();
    
    loadedMissionAnims.forEach(a => {
        try { if (natives.HAS_ANIMATION_LOADED(a)) natives.REMOVE_ANIMATION(a); } catch(e) {}
    });
    loadedMissionAnims = [];

    try {
        gta.cancelMission(true);
        if (!wasLeader) {
            if (passed) {
                natives.PRINT_WITH_NUMBER_BIG("M_PASS", reward, 5000, 1);
                natives.PLAY_MISSION_PASSED_TUNE(1);
            } else {
                natives.PRINT_BIG("M_FAIL", 5000, 1);
            }
        }
    } catch(e) {}
});

addEventHandler('onBeforeDrawHUD', function(event) {
    if (!mHud.active || mHud.modelId === -1) return;

    if (!mHud.isRemote) {
        let targets = Array.isArray(mHud.modelId) ? mHud.modelId : [mHud.modelId];
        let peds = getElementsByType(ELEMENT_PED);
        let lowestHp = 100;
        let foundAny = false;

        for (let p of peds) {
            if (targets.includes(p.modelIndex) && p.health > 0) {
                foundAny = true;
                if (p.health < lowestHp) {
                    lowestHp = p.health;
                }
            }
        }

        if (foundAny) {
            mHud.currentHp = lowestHp;
            if (lowestHp > mHud.maxHp) mHud.maxHp = lowestHp;
        }
    }

    let pct = Math.max(0, Math.min(1, mHud.currentHp / mHud.maxHp));
    let w = typeof gta.width === 'number' ? gta.width : 800;
    let startX = w - 150 - 85; 
    let y = 260;

    if (mHud.font) {
        mHud.font.render(mHud.title, new Vec2(startX - 12, y - 6), 0, 1.0, 0.0, 28.0, 0xFF61C2F7);
    }
    
    graphics.drawRectangle(null, new Vec2(startX, y), new Vec2(150, 25), 0xFF1B5982, 0xFF1B5982, 0xFF1B5982, 0xFF1B5982);
    if (pct > 0) {
        graphics.drawRectangle(null, new Vec2(startX, y), new Vec2(150 * pct, 25), 0xFF61C2F7, 0xFF61C2F7, 0xFF61C2F7, 0xFF61C2F7);
    }
});

setInterval(() => {
    if (mHud.active && !mHud.isRemote && mHud.currentHp > 0) {
        let targets = Array.isArray(mHud.modelId) ? mHud.modelId : [mHud.modelId];
        let vipPed = null;
        let lowestHp = 100;
        let peds = getElementsByType(ELEMENT_PED);

        for (let p of peds) {
            if (targets.includes(p.modelIndex) && p.health > 0) {
                if (p.health < lowestHp) {
                    lowestHp = p.health;
                    vipPed = p; 
                }
            }
        }
        if (vipPed) {
            let pos = vipPed.position;
            triggerNetworkEvent("s_syncVipHealth", lowestHp, mHud.maxHp, pos.x, pos.y, pos.z);
        }
    }
}, 500);

addNetworkHandler("c_syncVipHealth", (health, maxHealth, x, y, z) => {
    mHud.active = true;
    mHud.isRemote = true; 
    mHud.currentHp = health;
    mHud.maxHp = maxHealth;
});

let loadedMissionAnims = []; 

function sendDebug(step, details) {
    triggerNetworkEvent("s_crashLog", step, details);
}

const MISSION_MODELS_TO_CACHE = [
    107, 109, 110, 111, 113, 115, 116, 117, 122, 125, 127, 128, 130, 154, 186
];

setTimeout(() => {
    MISSION_MODELS_TO_CACHE.forEach(m => {
        try {
            if (typeof natives.REQUEST_MODEL === 'function') {
                natives.REQUEST_MODEL(m);
            }
        } catch(e) {}
    });
}, 5000);

addNetworkHandler("c_missionAnims", (anims, load) => {
    if (!Array.isArray(anims)) return;
    anims.forEach(anim => {
        let a = anim.toLowerCase();
        try {
            if (load) {
                if (!natives.HAS_ANIMATION_LOADED(a)) {
                    natives.REQUEST_ANIMATION(a);
                    if (!loadedMissionAnims.includes(a)) loadedMissionAnims.push(a);
                }
            } else {
                if (natives.HAS_ANIMATION_LOADED(a)) {
                    natives.REMOVE_ANIMATION(a);
                    loadedMissionAnims = loadedMissionAnims.filter(x => x !== a);
                }
            }
        } catch(e) {}
    });
});

let missionStartTime = 0;

addNetworkHandler("c_startMission", (id) => {
    sendDebug("MISSION_RECEIVED", `Got command to start mission ID: ${id}`);
    isLeaderOnMission = "starting";
    missionStartTime = Date.now();

    setTimeout(() => {
        try { 
            sendDebug("MISSION_NATIVE_START", `Executing gta.startMission(${id})`);
            gta.startMission(id); 
            sendDebug("MISSION_NATIVE_SUCCESS", `Mission ${id} started successfully!`);
        } catch(e) {
            sendDebug("MISSION_ERROR", e.message);
            isLeaderOnMission = false;
        }
    }, 500);
});

setInterval(() => {
    try {
        if (isLeaderOnMission === "starting") {
            if (gta.onMission === true) {
                sendDebug("DETECTOR_STATE", "gta.onMission is now TRUE. Transitioning to 'active'.");
                isLeaderOnMission = "active";
            } else if (missionStartTime > 0 && (Date.now() - missionStartTime) > 15000) {
                isLeaderOnMission = false;
                missionStartTime = 0;
                sendDebug("DETECTOR_TIMEOUT", "gta.startMission never began - reporting a failed mission.");
                triggerNetworkEvent("s_missionEnded", false);
            }
            return;
        }

        if (isLeaderOnMission === "active" && gta.onMission === false) {
            isLeaderOnMission = "checking"; 
            sendDebug("DETECTOR_TRIGGER", "Native mission ended. Holding for 2 seconds to let stats process...");

            setTimeout(() => {
                if (isLeaderOnMission !== "checking") {
                    sendDebug("DETECTOR_ABORT", "Evaluation aborted. Mission ended externally.");
                    return;
                }
                isLeaderOnMission = "reporting";

                let passed = true;
                if (!localPlayer || localPlayer.health <= 0) passed = false;

                sendDebug("DETECTOR_RESULT", `Reporting outcome: s_missionEnded(passed = ${passed})`);
                triggerNetworkEvent("s_missionEnded", passed);
            }, 2000);
        }
    } catch(e){}
}, 500);

const MSYNC_SCAN_MS = 300;
const MSYNC_MAX_PER_KIND = 64;
const MSYNC_MOVE_EPSILON = 0.5;
const MSYNC_REMOVE_GUARD = 150.0;
const MSYNC_PICKUP_REACH = 12.0;
const MSYNC_BLIP_ICON = 1;

const MSYNC_OBJECTIVE_MODEL = 431;
const MSYNC_OBJECTIVE_TYPE = 6;
const MSYNC_OBJECTIVE_DEDUPE = 2.5;

let msyncRunning = false;
let msyncSeen = { p: new Map(), m: new Map(), b: new Map() };

let msyncRelayed = {
    markers: new Map(),
    blips: new Map(),
    blipPickups: new Map(),
    pickups: new Map()
};

function msyncVec(pos) {
    if (!pos) return null;
    let x = Number(pos.x), y = Number(pos.y), z = Number(pos.z);
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null;
    return { x: x, y: y, z: z };
}

function msyncDistance(a, b) {
    let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function msyncCollect(kind) {
    let out = [];
    let list = null;

    try {
        if (kind === "p" && typeof getPickups === "function") list = getPickups();
        else if (kind === "m" && typeof getMarkers === "function") list = getMarkers();
        else if (kind === "b" && typeof getBlips === "function") list = getBlips();
    } catch (e) {
        return out;
    }
    if (!Array.isArray(list)) return out;

    for (let el of list) {
        if (!el || typeof el.id !== "number" || !isFinite(el.id)) continue;

        let pos = msyncVec(el.position);
        if (!pos) continue;

        if (kind === "p") {
            if (el.collected === true) continue;

            let model = Number(el.modelIndex);
            if (!isFinite(model) || model <= 0) model = Number(el.model);
            if (!isFinite(model) || model <= 0) continue;

            let ptype = Number(el.pickupType);
            ptype = (isFinite(ptype) && ptype >= 1 && ptype <= 20) ? Math.floor(ptype) : 2;

            out.push({ i: el.id, x: pos.x, y: pos.y, z: pos.z, model: Math.floor(model), ptype: ptype });
        } else if (kind === "m") {
            let radius = Number(el.radius);
            let colour = Number(el.colour);
            out.push({
                i: el.id, x: pos.x, y: pos.y, z: pos.z,
                r: (isFinite(radius) && radius > 0) ? radius : 1.5,
                c: isFinite(colour) ? colour : null
            });
        } else {
            if (el.parent) continue;
            out.push({ i: el.id, x: pos.x, y: pos.y, z: pos.z });
        }
    }

    return out;
}

function msyncDiff(kind, current, batch) {
    let seen = msyncSeen[kind];
    let section = batch[kind];
    let me = (localPlayer && localPlayer.position) ? localPlayer.position : null;

    if (me) current.sort((a, b) => msyncDistance(a, me) - msyncDistance(b, me));
    if (current.length > MSYNC_MAX_PER_KIND) current = current.slice(0, MSYNC_MAX_PER_KIND);

    let live = new Set();

    current.forEach(entry => {
        live.add(entry.i);
        let prev = seen.get(entry.i);

        if (!prev) {
            seen.set(entry.i, entry);
            section.a.push(entry);
            return;
        }

        let moved = (Math.abs(prev.x - entry.x) + Math.abs(prev.y - entry.y) + Math.abs(prev.z - entry.z)) > MSYNC_MOVE_EPSILON;
        let changed = moved
            || prev.r !== entry.r
            || prev.c !== entry.c
            || prev.model !== entry.model
            || prev.ptype !== entry.ptype;

        if (changed) {
            seen.set(entry.i, entry);
            section.u.push(entry);
        }
    });

    seen.forEach((entry, id) => {
        if (live.has(id)) return;
        if (me && msyncDistance(me, entry) > MSYNC_REMOVE_GUARD) return;
        seen.delete(id);
        section.r.push(id);
    });
}

function msyncPublish() {
    let batch = { p: { a: [], u: [], r: [] }, m: { a: [], u: [], r: [] }, b: { a: [], u: [], r: [] } };

    msyncDiff("p", msyncCollect("p"), batch);
    msyncDiff("m", msyncCollect("m"), batch);
    msyncDiff("b", msyncCollect("b"), batch);

    let hasChanges = false;
    for (let kind of ["p", "m", "b"]) {
        let section = batch[kind];
        if (section.a.length > 0 || section.u.length > 0 || section.r.length > 0) {
            hasChanges = true;
            break;
        }
    }
    if (!hasChanges) return;

    try { triggerNetworkEvent("s_msync", JSON.stringify(batch)); } catch (e) {}
}

function msyncDestroyLocal(map) {
    map.forEach(el => { try { destroyElement(el); } catch (e) {} });
    map.clear();
}

function msyncClearRelayed() {
    msyncDestroyLocal(msyncRelayed.markers);
    msyncDestroyLocal(msyncRelayed.blips);
    msyncRelayed.blipPickups.forEach(tracked => {
        try { if (tracked && tracked.el) destroyElement(tracked.el); } catch (e) {}
    });
    msyncRelayed.blipPickups.clear();
    msyncRelayed.pickups.clear();
}

function msyncProbe() {
    let bits = [];

    let rawPickups = -1;
    try {
        if (typeof getPickups === "function") {
            let list = getPickups();
            rawPickups = Array.isArray(list) ? list.length : -1;
        }
    } catch (e) {}
    bits.push(`pickups ${msyncCollect("p").length}/${rawPickups}`);

    let rawMarkers = -1;
    try {
        if (typeof getMarkers === "function") {
            let list = getMarkers();
            rawMarkers = Array.isArray(list) ? list.length : -1;
        }
    } catch (e) {}
    bits.push(`markers ${msyncCollect("m").length}/${rawMarkers}`);

    let rawBlips = -1;
    try {
        if (typeof getBlips === "function") {
            let list = getBlips();
            rawBlips = Array.isArray(list) ? list.length : -1;
        }
    } catch (e) {}
    bits.push(`blips ${msyncCollect("b").length}/${rawBlips}`);

    let samples = [];
    try {
        let list = (typeof getPickups === "function") ? getPickups() : null;
        if (Array.isArray(list)) {
            let myPos = (localPlayer && localPlayer.position) ? localPlayer.position : null;
            list.slice(0, 4).forEach(el => {
                let model = Number(el.modelIndex);
                let ptype = Number(el.pickupType);
                let dist = (myPos && el.position) ? Math.round(msyncDistance(myPos, el.position)) : -1;
                samples.push(`#${el.id} model=${isFinite(model) ? model : "?"} type=${isFinite(ptype) ? ptype : "?"} gone=${el.collected === true} d=${dist}`);
            });
        }
    } catch (e) {}

    let head = (isLeaderOnMission === "active") ? "mission ACTIVE" : `mission ${String(isLeaderOnMission)}`;
    let tail = samples.length ? ` | ${samples.join(" ; ")}` : "";
    return `[MSYNC] ${head} (onMission=${String(gta.onMission)}) | ${bits.join(" | ")}${tail}`;
}

addNetworkHandler("c_msyncProbe", () => {
    let text = "";
    try { text = msyncProbe(); } catch (e) { text = "[MSYNC] probe error: " + e.message; }
    try { triggerNetworkEvent("s_msyncProbe", text); } catch (e) {}
});

function msyncApplyMarkers(list) {
    let map = msyncRelayed.markers;
    let live = new Set();

    if (Array.isArray(list)) {
        list.forEach(raw => {
            if (!raw || typeof raw.i !== "number" || !isFinite(raw.i)) return;

            let pos = msyncVec(raw);
            if (!pos) return;

            live.add(raw.i);

            let radius = Number(raw.r);
            if (!isFinite(radius) || radius <= 0) radius = 1.5;

            let marker = map.get(raw.i);
            if (!marker) {
                try { marker = gta.createSphere(new Vec3(pos.x, pos.y, pos.z), radius); } catch (e) { marker = null; }
                if (marker) map.set(raw.i, marker);
            }
            if (!marker) return;

            try { marker.position = new Vec3(pos.x, pos.y, pos.z); } catch (e) {}
            try { marker.radius = radius; } catch (e) {}
            try {
                let colour = Number(raw.c);
                if (raw.c !== null && raw.c !== undefined && isFinite(colour)) marker.colour = colour;
            } catch (e) {}
        });
    }

    map.forEach((el, id) => {
        if (live.has(id)) return;
        try { destroyElement(el); } catch (e) {}
        map.delete(id);
    });
}

function msyncApplyBlips(list) {
    let map = msyncRelayed.blips;
    let live = new Set();

    if (Array.isArray(list)) {
        list.forEach(raw => {
            if (!raw || typeof raw.i !== "number" || !isFinite(raw.i)) return;

            let pos = msyncVec(raw);
            if (!pos) return;

            live.add(raw.i);

            let blip = map.get(raw.i);
            if (!blip) {
                try { blip = gta.createBlip(new Vec3(pos.x, pos.y, pos.z), MSYNC_BLIP_ICON, 2, 0); } catch (e) { blip = null; }
                if (blip) map.set(raw.i, blip);
            }

            if (blip) {
                try { blip.position = new Vec3(pos.x, pos.y, pos.z); } catch (e) {}
            }

            msyncEnsureObjectivePickup(raw.i, pos);
        });
    }

    map.forEach((el, id) => {
        if (live.has(id)) return;
        try { destroyElement(el); } catch (e) {}
        map.delete(id);
    });

    msyncRelayed.blipPickups.forEach((tracked, id) => {
        if (live.has(id)) return;
        try { if (tracked && tracked.el) destroyElement(tracked.el); } catch (e) {}
        msyncRelayed.blipPickups.delete(id);
    });
}

function msyncEnsureObjectivePickup(id, pos) {
    let tracked = msyncRelayed.blipPickups.get(id);

    if (tracked) {
        tracked.x = pos.x; tracked.y = pos.y; tracked.z = pos.z;
        try { if (tracked.el) tracked.el.position = new Vec3(pos.x, pos.y, pos.z); } catch (e) {}
        return;
    }

    for (let p of msyncRelayed.pickups.values()) {
        if (msyncDistance(p, pos) < MSYNC_OBJECTIVE_DEDUPE) return;
    }

    let pickup = null;
    try {
        pickup = gta.createPickup(MSYNC_OBJECTIVE_MODEL, new Vec3(pos.x, pos.y, pos.z), MSYNC_OBJECTIVE_TYPE);
    } catch (e) { pickup = null; }

    if (pickup) msyncRelayed.blipPickups.set(id, { el: pickup, x: pos.x, y: pos.y, z: pos.z });
}

function msyncApplyPickups(list) {
    let map = msyncRelayed.pickups;
    map.clear();

    if (!Array.isArray(list)) return;
    list.forEach(raw => {
        if (!raw || typeof raw.i !== "number" || !isFinite(raw.i)) return;
        let pos = msyncVec(raw);
        if (!pos) return;
        map.set(raw.i, pos);
    });
}

addNetworkHandler("c_msyncState", (json) => {
    let state = null;
    try { state = JSON.parse(json); } catch (e) { return; }
    if (!state || typeof state !== "object") return;

    try {
        msyncApplyMarkers(state.m);
        msyncApplyBlips(state.b);
        msyncApplyPickups(state.p);
    } catch (e) {}
});

setInterval(() => {
    try {
        if (isLeaderOnMission !== "active") {
            if (msyncRunning) {
                msyncRunning = false;
                msyncSeen = { p: new Map(), m: new Map(), b: new Map() };
            }
            return;
        }

        if (!msyncRunning) {
            msyncRunning = true;
            msyncSeen = { p: new Map(), m: new Map(), b: new Map() };
        }

        msyncPublish();
    } catch (e) {}
}, MSYNC_SCAN_MS);

setInterval(() => {
    try {
        msyncRelayed.blipPickups.forEach(tracked => {
            if (!tracked) return;
            let collected = false;
            try { collected = (tracked.el === null || tracked.el === undefined || tracked.el.collected === true); } catch (e) { collected = false; }
            if (!collected) return;

            try { if (tracked.el) destroyElement(tracked.el); } catch (e) {}
            tracked.el = null;
            try {
                tracked.el = gta.createPickup(MSYNC_OBJECTIVE_MODEL, new Vec3(tracked.x, tracked.y, tracked.z), MSYNC_OBJECTIVE_TYPE);
            } catch (e) { tracked.el = null; }
        });

        if (msyncRelayed.pickups.size === 0) return;
        if (!localPlayer || !localPlayer.position) return;

        let live = msyncCollect("p");
        let myPos = localPlayer.position;

        msyncRelayed.pickups.forEach((pos, id) => {
            if (msyncDistance(myPos, pos) > MSYNC_PICKUP_REACH) return;

            let stillThere = false;
            for (let p of live) {
                if (msyncDistance(p, pos) < 3.0) { stillThere = true; break; }
            }
            if (stillThere) return;

            msyncRelayed.pickups.delete(id);
            try { triggerNetworkEvent("s_msyncPicked", pos.x, pos.y, pos.z); } catch (e) {}
        });
    } catch (e) {}
}, 500);

let sd = { active: false, driver: null, veh: null, handle: 0 };

function stopAutopilot(takeDriverSeat) {
    try { if (sd.driver) destroyElement(sd.driver); } catch(e) {}
    try { if (sd.handle > 0) natives.CAR_SET_IDLE(sd.handle); } catch(e) {}
    try { if (sd.veh && typeof sd.veh.setCarCruiseSpeed === "function") sd.veh.setCarCruiseSpeed(0.0); } catch(e) {}

    if (takeDriverSeat) {
        try {
            if (sd.veh && localPlayer && !localPlayer.vehicle) {
                localPlayer.warpIntoVehicle(sd.veh, 0);
            }
        } catch(e) {}
    }

    sd.active = false;
    sd.driver = null;
    sd.veh = null;
    sd.handle = 0;
}

addNetworkHandler("c_selfdrive", (x, y, z) => {
    if (!localPlayer || !localPlayer.vehicle) return;

    if (sd.active) {
        stopAutopilot(true);
        return;
    }

    let vehicle = localPlayer.vehicle;

    let handle = 0;
    try {
        let h = natives.STORE_CAR_PLAYER_IS_IN_NO_SAVE(0);
        if (typeof h === "number" && h > 0) handle = h;
    } catch(e) { handle = 0; }

    let driver = null;
    try { driver = gta.createPed(11, localPlayer.position); } catch(e) { driver = null; }

    if (!driver) {
        if (typeof gta.smallMessage === 'function') gta.smallMessage("Could not start autopilot.", 3000, 1);
        return;
    }

    try {
        localPlayer.warpIntoVehicle(vehicle, 1);
        driver.warpIntoVehicle(vehicle, 0);
        driver.alpha = 0;
    } catch(e) {
        try { destroyElement(driver); } catch(ex) {}
        try { localPlayer.warpIntoVehicle(vehicle, 0); } catch(ex) {}
        return;
    }

    sd.active = true;
    sd.driver = driver;
    sd.veh = vehicle;
    sd.handle = handle;

    try {
        vehicle.setCarCruiseSpeed(15.0);
        vehicle.setDrivingStyle(2);
    } catch(e) {}

    try {
        if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
            vehicle.driveTo(new Vec3(x, y, z));
        } else {
            vehicle.wanderRandomly();
        }
    } catch(e) {}
});

addEventHandler('onPedExitVehicle', function(event, ped) {
    if (ped === localPlayer && (sd.active || sd.driver)) {
        stopAutopilot(false);
    }
});

addNetworkHandler("c_eject", function() {
    if (localPlayer && localPlayer.vehicle) {
        try { localPlayer.removeFromVehicle(); } catch(e) {}
    }
});

const VC_BIKES = [166, 178, 191, 192, 193, 198];
let activeEnteredSeats = new Map();

function getVehicleOccupants(vehicle) {
    try {
        let occupants = vehicle ? vehicle.getOccupants() : null;
        return Array.isArray(occupants) ? occupants : [];
    } catch(e) {
        return [];
    }
}

function getPedActualSeat(ped, vehicle, eventSeat) {
    let fallbackSeat = (eventSeat !== undefined && eventSeat !== null) ? eventSeat : 0;
    if (!ped) return fallbackSeat;

    if (typeof ped.seat === 'number' && ped.seat >= 0 && ped.seat < 9) {
        return ped.seat;
    }

    let occupants = getVehicleOccupants(vehicle);
    for (let occ of occupants) {
        if (occ && occ.id === ped.id && typeof occ.seat === 'number') {
            return occ.seat;
        }
    }

    if (fallbackSeat === 0 && occupants.length > 0) {
        let driverTaken = false;
        let occupiedSeats = [];
        for (let occ of occupants) {
            if (!occ) continue;
            if (typeof occ.seat === 'number') {
                occupiedSeats.push(occ.seat);
                if (occ.seat === 0 && occ.id !== ped.id) driverTaken = true;
            }
        }

        if (driverTaken) {
            for (let i = 1; i < 9; i++) {
                if (occupiedSeats.indexOf(i) === -1) {
                    fallbackSeat = i;
                    break;
                }
            }
        }
    }

    return fallbackSeat;
}

setInterval(() => {
    if (!localClient || !localPlayer || !localPlayer.vehicle) return;
    try {
        let myVehicle = localPlayer.vehicle;
        let myActualSeat = getPedActualSeat(localPlayer, myVehicle);

        if (myActualSeat === 0) {
            let occupants = getVehicleOccupants(myVehicle);
            let driverOverlap = null;
            for (let occ of occupants) {
                if (occ && occ.id !== localPlayer.id && occ.seat === 0) {
                    driverOverlap = occ;
                    break;
                }
            }

            if (driverOverlap) {
                let isBike = VC_BIKES.includes(myVehicle.modelIndex);
                let maxPassengerSeat = isBike ? 1 : 8;
                let safeDestinationSeat = -1;

                let occupiedSeats = occupants.map(o => (o && typeof o.seat === 'number') ? o.seat : -1);
                for (let i = 1; i <= maxPassengerSeat; i++) {
                    if (!occupiedSeats.includes(i)) {
                        safeDestinationSeat = i;
                        break;
                    }
                }
                
                if (safeDestinationSeat !== -1) {
                    localPlayer.warpIntoVehicle(myVehicle, safeDestinationSeat);
                    activeEnteredSeats.set(localPlayer.id, { vehicleId: myVehicle.id, seat: safeDestinationSeat });
                } else {
                    localPlayer.removeFromVehicle();
                }
            }
        }
    } catch(e) {}
}, 250);

let trafficYielded = false;
let activePlayers = [];

addNetworkHandler("s_activeClients", (listStr) => {
    try { activePlayers = JSON.parse(listStr); } catch(e){}
});

setInterval(() => {
    triggerNetworkEvent("c_heartbeat");
}, 1000);

setInterval(() => {
    if (!localClient || !localPlayer) return;

    let myPos = localPlayer.position;
    let yieldTraffic = false;
    let clients = getClients();
    
    for (let c of clients) {
        if (c === localClient || !c.player) continue;
        if (!activePlayers.includes(c.index)) continue; 

        let dist = c.player.position.distance(myPos);
        if (dist < 100.0) {
            if (c.index < localClient.index) {
                yieldTraffic = true;
                break;
            }
        }
    }

    if (yieldTraffic !== trafficYielded) {
        trafficYielded = yieldTraffic;
        let density = yieldTraffic ? 0.5 : 1.0; 

        try {
            natives.SET_CAR_DENSITY_MULTIPLIER(density);
            natives.SET_PED_DENSITY_MULTIPLIER(density);
            
            let status = yieldTraffic ? "Yielded to active player" : "Taking over traffic";
            triggerNetworkEvent("s_crashLog", "TRAFFIC_SYNC", `Traffic density: ${density} (${status})`);
        } catch(e) {}
    }
}, 2000);

addNetworkHandler("c_set100Percent", () => {
    try {
        if (typeof natives.GET_PROGRESS_PERCENTAGE !== 'function' || typeof natives.PLAYER_MADE_PROGRESS !== 'function') return;

        let initialProgress = natives.GET_PROGRESS_PERCENTAGE();
        if (initialProgress >= 100.0) return;

        let count = 0;
        let progInterval = setInterval(() => {
            if (natives.GET_PROGRESS_PERCENTAGE() >= 100.0 || count >= 100) {
                clearInterval(progInterval);
                return;
            }
            natives.PLAYER_MADE_PROGRESS(1);
            count++;
        }, 50);
    } catch(e) {}
});

addEventHandler('onPedEnterVehicle', function(event, ped, vehicle, seat) {
    if (ped && vehicle && ped.isType(ELEMENT_PLAYER)) {
        setTimeout(() => {
            try {
                if (!ped || !vehicle) return;
                
                let isBike = VC_BIKES.includes(vehicle.modelIndex);
                let safeSeat = getPedActualSeat(ped, vehicle, seat);
                
                if (isBike && safeSeat > 1) safeSeat = 1;
                
                activeEnteredSeats.set(ped.id, { vehicleId: vehicle.id, seat: safeSeat });
                triggerNetworkEvent("OnPedEnteredVehicleEx", ped.id, vehicle.id, safeSeat);
            } catch(e) {}
        }, 20);
    }
});

addEventHandler('onPedExitVehicle', function(event, ped, vehicle) {
    if (ped && ped.isType(ELEMENT_PLAYER)) {
        triggerNetworkEvent("OnPedExitedVehicleEx", ped.id);
        
        if (vehicle) {
            let exitVehId = vehicle.id;
            setTimeout(() => {
                try {
                    let record = activeEnteredSeats.get(ped.id);
                    if (record && record.vehicleId === exitVehId) {
                        activeEnteredSeats.delete(ped.id);
                    }
                } catch(e) {}
            }, 100);
        } else {
            setTimeout(() => {
                try { activeEnteredSeats.delete(ped.id); } catch(e) {}
            }, 100);
        }
    }
});

try {
    addEventHandler('onPedEnteringVehicle', function(event, ped, vehicle, seat) {
        if (ped && vehicle && ped.isType(ELEMENT_PLAYER)) {
            let safeSeat = (seat !== undefined && seat !== null) ? seat : 0;
            triggerNetworkEvent("OnPedEnteringVehicleEx", ped.id, vehicle.id, safeSeat);
        }
    });
} catch (e) {}

try {
    addEventHandler('onPedExitingVehicle', function(event, ped, vehicle, seat) {
        if (ped && vehicle && ped.isType(ELEMENT_PLAYER)) {
            let isBike = VC_BIKES.includes(vehicle.modelIndex);
            let safeSeat = undefined;
            
            let record = activeEnteredSeats.get(ped.id);
            if (record && record.vehicleId === vehicle.id) safeSeat = record.seat;
            if (safeSeat === undefined || safeSeat === null) safeSeat = getPedActualSeat(ped, vehicle, seat);
            if (isBike && safeSeat > 1) safeSeat = 1;
            
            triggerNetworkEvent("OnPedExitingVehicleEx", ped.id, vehicle.id, safeSeat);
        }
    });
} catch (e) {}

bindKey(SDLK_g, KEYSTATE_DOWN, () => {
    if (!isPassengerGEnabled) return;
    if (!localPlayer || localPlayer.vehicle) return;
    
    let nearestVeh = null;
    let minDist = 6.0; 
    
    let vehicles = getVehicles();
    for (let v of vehicles) {
        let dist = v.position.distance(localPlayer.position);
        if (dist < minDist) {
            minDist = dist;
            nearestVeh = v;
        }
    }
    
    if (nearestVeh) {
        let singleSeaters = [155, 162, 171, 194, 195, 215, 231];
        if (singleSeaters.includes(nearestVeh.modelIndex)) {
            if (typeof gta.smallMessage === 'function') gta.smallMessage("This vehicle has no passenger seats!", 3000, 1);
            return;
        }

        try {
            let isBike = VC_BIKES.includes(nearestVeh.modelIndex);
            let maxPassengerSeat = isBike ? 1 : 8;
            let targetSeat = -1;
            
            let occupants = getVehicleOccupants(nearestVeh);
            for (let i = 1; i <= maxPassengerSeat; i++) {
                let seatTaken = false;
                for (let occ of occupants) {
                    if (occ && occ.seat === i) {
                        seatTaken = true;
                        break;
                    }
                }
                if (!seatTaken) {
                    targetSeat = i;
                    break;
                }
            }
            
            if (targetSeat !== -1) {
                localPlayer.warpIntoVehicle(nearestVeh, targetSeat); 
                activeEnteredSeats.set(localPlayer.id, { vehicleId: nearestVeh.id, seat: targetSeat });
                triggerNetworkEvent("OnPedEnteringVehicleEx", localPlayer.id, nearestVeh.id, targetSeat);
                setTimeout(() => {
                    triggerNetworkEvent("OnPedEnteredVehicleEx", localPlayer.id, nearestVeh.id, targetSeat);
                }, 20);
            } else {
                if (typeof gta.smallMessage === 'function') gta.smallMessage("Vehicle is full!", 3000, 1);
            }
        } catch(e) {}
    }
});

setTimeout(() => {
    triggerNetworkEvent("c_requestSpawn");
}, 1000);

function strip3DArrow(blip) {
    try {
        if (blip && blip.isType(ELEMENT_BLIP)) {
            if (typeof natives.CHANGE_BLIP_DISPLAY === "function") {
                natives.CHANGE_BLIP_DISPLAY(blip, 2);
            }
        }
    } catch(e) {}
}

addEventHandler("onElementCreate", function(event, element) {
    if (element && element.isType(ELEMENT_BLIP)) {
        strip3DArrow(element);
    }
});

setInterval(() => {
    try {
        if (typeof getBlips === "function") {
            let blips = getBlips();
            if (Array.isArray(blips)) {
                blips.forEach(b => strip3DArrow(b));
            }
        }
    } catch(e) {}
}, 500);

let remotePlayerBlips = new Map();

function getStreamedClientPed(clientId) {
    try {
        let clients = getClients();
        for (let c of clients) {
            if (c && c.index === clientId && c.player && c.player.position) {
                return c.player;
            }
        }
    } catch (e) {}
    return null;
}

addNetworkHandler("c_syncPlayerBlips", (json) => {
    if (typeof localClient === "undefined" || !localClient) return;

    let list = null;
    try { list = JSON.parse(json); } catch (e) { return; }
    if (!Array.isArray(list)) return;

    let myPos = (typeof localPlayer !== "undefined" && localPlayer && localPlayer.position) ? localPlayer.position : null;
    let aliveIds = new Set();

    list.forEach(p => {
        if (!p || typeof p.id !== "number") return;
        if (p.id === localClient.index) return;

        aliveIds.add(p.id);

        let entry = remotePlayerBlips.get(p.id);
        let streamedPed = getStreamedClientPed(p.id);

        let dist = 9999;
        if (myPos && streamedPed) {
            try { dist = myPos.distance(streamedPed.position); } catch (e) { dist = 9999; }
        }

        let wantAttached = false;
        if (streamedPed && typeof gta.createBlipAttachedTo === "function") {
            if (entry && entry.mode === "attached") {
                wantAttached = (dist < 300.0);
            } else {
                wantAttached = (dist < 280.0);
            }
        }

        if (wantAttached) {
            if (!entry || entry.mode !== "attached" || entry.pedRef !== streamedPed) {
                let newBlip = null;
                try { newBlip = gta.createBlipAttachedTo(streamedPed, 0, 2, p.col, true, false); } catch (e) { newBlip = null; }

                if (newBlip) {
                    if (entry && entry.blip) { try { destroyElement(entry.blip); } catch (e) {} }
                    remotePlayerBlips.set(p.id, {
                        blip: newBlip, mode: "attached", pedRef: streamedPed,
                        x: p.x, y: p.y, z: p.z, col: p.col
                    });
                }
            }
        } else {
            let moved = !entry || (Math.abs(entry.x - p.x) + Math.abs(entry.y - p.y) + Math.abs(entry.z - p.z)) > 3.0;
            if (!entry || entry.mode !== "coord" || moved) {
                let newBlip = null;
                try { newBlip = gta.createBlip(new Vec3(p.x, p.y, p.z), 0, 2, p.col); } catch (e) { newBlip = null; }

                if (newBlip) {
                    if (entry && entry.blip) { try { destroyElement(entry.blip); } catch (e) {} }
                    remotePlayerBlips.set(p.id, {
                        blip: newBlip, mode: "coord", pedRef: null,
                        x: p.x, y: p.y, z: p.z, col: p.col
                    });
                }
            }
        }
    });

    remotePlayerBlips.forEach((entry, id) => {
        if (!aliveIds.has(id)) {
            if (entry.blip) { try { destroyElement(entry.blip); } catch (e) {} }
            remotePlayerBlips.delete(id);
        }
    });
});
