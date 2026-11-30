"use strict";

// ----------------------------------------------------------------------------
// Interiors Resource
// ----------------------------------------------------------------------------

bindEventHandler("OnResourceStart", thisResource, function (event, resource) {
	if (game.game == GAME_GTA_III) {
		console.error("[Interiors] Interiors are not available on this game!");
		console.log("[Interiors] This resource will now stop.");
		thisResource.stop();
	}
});

// ----------------------------------------------------------------------------

let currentEntryPoint = -1;

let entryPoints = [
	false, // GTA III
	false, // (reserved)

	[ // GTA Vice City
		//      Name,                    Position,       Range, Interior, Angle,     TeleportPos, TeleportHeading, ExitInterior
		["North Point Mall", new Vec3(379.66, 998.47, 18.76), 2.0, 4, 3.13, new Vec3(379.62, 1007.00, 19.22), 0.05, 0],
		["North Point Mall", new Vec3(448.95, 999.73, 18.79), 2.0, 4, -3.10, new Vec3(448.24, 1007.20, 19.18), 0.05, 0],
		["North Point Mall", new Vec3(352.85, 1124.52, 18.64), 2.0, 4, 1.61, new Vec3(361.72, 1124.93, 18.93), -1.58, 0],
		["North Point Mall", new Vec3(379.68, 1253.29, 18.85), 2.0, 4, 0.04, new Vec3(379.79, 1246.83, 19.16), -3.06, 0],
		["North Point Mall", new Vec3(448.17, 1253.27, 18.70), 2.0, 4, 0.00, new Vec3(448.60, 1246.43, 19.06), -3.11, 0],
		["North Point Mall", new Vec3(475.04, 1124.36, 17.95), 2.0, 4, 1.65, new Vec3(468.24, 1123.66, 18.34), 1.54, 0],

		["Malibu Club", new Vec3(489.83, -76.49, 11.48), 2.0, 17, 0.79, false, 0.00, 0],
		["Washington Beach Police Station", new Vec3(396.38, -472.96, 12.34), 2.0, 12, 2.40, new Vec3(394.74, -475.02, 12.34), 2.46, 0],
		["Ocean Beach Apartment", new Vec3(26.67, -1328.89, 13.00), 0.5, 11, -0.04, false, 0.00, 0],
		["Ocean View Hotel", new Vec3(228.53, -1277.12, 12.07), 2.0, 1, 1.41, false, 0.00, 0],
		["Biker Bar", new Vec3(-597.41, 651.84, 11.30), 1.0, 11, 0.15, new Vec3(-597.25, 650.79, 11.67), -3.03, 0],

		["Vercetti Mansion Roof Entrance", new Vec3(-340.46, -573.75, 36.94), 1.0, 2, 1.50, false, 0.00, 0],
		["Vercetti Mansion Basement Entrance", new Vec3(-353.67, -590.41, 11.60), 3.12, 2, 0.05, new Vec3(-353.86, -582.82, 11.60), -3.11, 0],
		["Vercetti Mansion Main Entrance", new Vec3(-379.14, -551.65, 19.32), 1.5, 2, 0.10, new Vec3(-378.40, -557.84, 19.57), -3.11, 0],

		["Ammunation Range and Training Area", new Vec3(-667.79, 1217.51, 11.10), 2.0, 10, 0.00, false, 0.00, 0],
		["Bank", new Vec3(-894.52, -341.16, 13.45), 2.0, 3, -1.54, new Vec3(-901.16, -341.15, 13.38), 1.54, 0],
		["Downtown Roof Building", new Vec3(-830.77, 1312.15, 11.54), 2.0, 0, -2.82, new Vec3(-811.81, 1354.21, 66.46), 1.55, 0],
		["Washington Beach VCPD Roof", new Vec3(386.46, -473.03, 21.57), 0.5, 12, 0.93, new Vec3(379.35, -493.53, 12.33), 2.46, 0],
		["Poll Position", new Vec3(97.53, -1472.06, 10.43), 0.5, 5, -2.43, new Vec3(95.68, -1469.00, 10.56), 0.51, 0],
		["Rosenberg's Office", new Vec3(120.82, -827.98, 10.62), 0.5, 6, 0.87, new Vec3(137.12, -1370.16, 13.18), 1.19, 0],
		["Bloodring Arena", new Vec3(-1080.49, 1331.16, 13.91), 3.0, 15, -1.54, new Vec3(-1443.58, 933.22, 262.39), -1.54, 0],
		["Auntie Poulet's House", new Vec3(-962.72, 146.11, 9.395), 0.5, 12, -3.0, new Vec3(-962.83, 146.96, 9.395), 0.0, 0],
	//	["Bank's Elevator", new Vec3(-938.47, -351.58, 17.80378), 1, 3, -1.57, new Vec3(-938.81873, -351.68909, 7.22692), -1.57, 3],
		["Love First 1", new Vec3(-893.44147, 1054.5116, 15.6837), 1, 8, -1.57, new Vec3(-947.86,  1084, 11.094), -1.57, 0],
		["Love First 1(2)", new Vec3(-901.46088, 1061.20508, 11.094), 1, 8, -1.57, new Vec3(-901.46088, 1061.20508, 11.094), -1.57, 8],
		["Love First 2", new Vec3(-880, 1159.26, 11.23), 1, 9, -1.57, new Vec3(-877.75, 1160.37, 17.81), 1.57, 0],
		["Hotel", new Vec3(475.8558, 30.14169, 12.07), 1, 0, -1.57, new Vec3(462.1, 30.41, 30.97), -1.57, 0],
		["Mission Building", new Vec3(-576.74689, 806.32, 22.87), 1, 0, 1.57, new Vec3(-574.74689, 806.32, 22.87), -1.57, 0],
		["Mission Building2", new Vec3(-560.54596, 782.28, 22.87), 1, 0, 1.57, new Vec3(-554.61, 788.01, 97.51), 1.57, 0],

	],
	[ // GTA San Andreas
		// ???? ?????
	],
];

// ----------------------------------------------------------------------------

addEventHandler("OnProcess", function (deltaTime) {
	if (game.game != GAME_GTA_VC) {
		return;
	}

	if (localPlayer == null) {
		return;
	}

	const points = entryPoints[game.game];
	if (!points) return;

	// ????? currentEntryPoint, ???? ????? ???? ?????? ?? ????? ?????
	if (currentEntryPoint >= 0) {
		const entry = points[currentEntryPoint];
		const distToEntry = localPlayer.position.distance(entry[1]);
		const range = entry[2];

		let farFromBoth = distToEntry >= range + 2;

		if (entry[5] !== false) {
			const distToExit = localPlayer.position.distance(entry[5]);
			farFromBoth = farFromBoth && (distToExit >= range + 2);
		}

		if (farFromBoth) {
			currentEntryPoint = -1;
		}
	}

	// ????????? ??? ?????
	for (let i = 0; i < points.length; i++) {
		if (currentEntryPoint !== -1) continue; // ??? ? ???????? ????????

		const entry = points[i];
		const name = entry[0];
		const pos = entry[1];
		const range = entry[2];
		const interior = entry[3];
		const angle = entry[4];
		const teleportPos = entry[5];
		const teleportHeading = entry[6];
		const exitInterior = entry[7] !== undefined ? entry[7] : 0; // ????? ????????

		// ???? ? ????????
		if (localPlayer.position.distance(pos) <= range) {
			game.setPlayerControl(false);
			localPlayer.invincible = true;
			game.fadeCamera(false, 0.5, toColour(0, 0, 0, 255));
			currentEntryPoint = i;

			if (teleportPos === false) {
				// ?????? ????? ?????????
				if (game.cameraInterior == interior) {
					setTimeout(switchInteriorAndFadeIn, 500, -1); // ????? ? exitInterior
				} else {
					setTimeout(switchInteriorAndFadeIn, 500, interior);
				}
			} else {
				// ???????? + ????? ?????????
				setTimeout(switchInteriorAndFadeIn, 500, interior, teleportPos, teleportHeading);
			}
			return;
		}

		// ????? ?? ????????? (???? ???? ?????? ?????)
		if (teleportPos !== false) {
			if (localPlayer.position.distance(teleportPos) <= range) {
				game.setPlayerControl(false);
				localPlayer.invincible = true;
				game.fadeCamera(false, 0.5, toColour(0, 0, 0, 255));
				currentEntryPoint = i;

				// ??????? ? ????????? exitInterior ? ???????????? ?? ???????? ???????
				setTimeout(switchInteriorAndFadeIn, 500, exitInterior, pos, angle);
				return;
			}
		}
	}
});

// ----------------------------------------------------------------------------

function switchInteriorAndFadeIn(interiorID, position = false, heading = false) {
	if (interiorID !== -1) {
		localPlayer.interior = interiorID;
		game.cameraInterior = interiorID;
	} else {
		// ?? ?????? ?????? — ???? ???????? -1, ?????? 0
		localPlayer.interior = 0;
		game.cameraInterior = 0;
	}

	if (position !== false) {
		localPlayer.position = position;
	}

	if (heading !== false) {
		localPlayer.heading = heading;
	}

	game.fadeCamera(true, 0.5, toColour(0, 0, 0, 255));
	game.setPlayerControl(true);
	localPlayer.invincible = false;
}

// ----------------------------------------------------------------------------
