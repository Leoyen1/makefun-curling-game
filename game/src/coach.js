// The skip's voice: a plain-language shot call before delivery,
// a predicted stopping zone while aiming, and a result call after
// the stones settle. It reads the same state the scorer uses, so
// the advice never promises a position the rules would not count.

import { HOUSE_R, TEE_X, otherTeam } from "./config.js";
import { distanceToTee } from "./physics.js";
import { counting, houseStones, isGuard, isLastStone } from "./state.js";

function teamName(team) {
  return team === "red" ? "You" : "Blue";
}

export function shotCall(match, team) {
  const opp = otherTeam(team);
  const count = counting(match);
  const last = isLastStone(match, team);
  const hammer = match.hammer === team;
  if (last && hammer && count.team === team) {
    return {
      title: "Hammer stone: draw for two",
      detail: "Finish inside the counter without moving it out.",
    };
  }
  if (last && hammer && count.team === opp) {
    return {
      title: "Hammer stone: take the point",
      detail: "Remove the counter or freeze beside it.",
    };
  }
  if (count.team === opp) {
    return {
      title: `${teamName(opp)} is counting ${count.count}`,
      detail: "Take out the shot stone, or freeze to it.",
    };
  }
  if (count.team === team) {
    const guarded = match.stones.some((s) => s.team === team && isGuard(s));
    return guarded
      ? {
          title: `You count ${count.count}, guard is up`,
          detail: "Add a second counter behind the guard.",
        }
      : {
          title: `You count ${count.count}`,
          detail: "Put a guard in front before Blue removes it.",
        };
  }
  if (match.thrown.red + match.thrown.blue < 2) {
    return {
      title: "Open the end",
      detail: "A centre guard starts the argument; a draw claims it.",
    };
  }
  return {
    title: "House is open",
    detail: "Draw to the button and make Blue chase.",
  };
}

export function predictedZone(path) {
  if (!path || !path.length) return "";
  const end = path[path.length - 1];
  const d = Math.hypot(end.x - TEE_X, end.y);
  if (d <= 0.32) return "Predicted: on the button";
  if (d <= HOUSE_R) return "Predicted: counting in the house";
  if (end.x > 9.5 && end.x < TEE_X - HOUSE_R) {
    return "Predicted: guard zone";
  }
  if (end.x >= TEE_X + HOUSE_R) return "Predicted: through the house";
  return "Predicted: short of the house";
}

function liveKeys(stones) {
  return stones.filter((s) => s.live)
    .map((s) => `${s.team}:${s.x.toFixed(2)}:${s.y.toFixed(2)}`);
}

export function resultCall(before, match, team) {
  const opp = otherTeam(team);
  const beforeOpp = before.filter((s) => s.live && s.team === opp).length;
  const afterOpp = match.stones.filter((s) => s.live && s.team === opp).length;
  const removed = Math.max(0, beforeOpp - afterOpp);
  const count = counting(match);
  const house = houseStones(match);
  const deliveredInHouse = house.some((s) => s.team === team);
  if (removed >= 2) {
    return {
      title: `Double takeout! ${removed} ${teamName(opp)} stones gone`,
      detail: count.team ? `${teamName(count.team)} counts ${count.count}.`
        : "The house is clear.",
    };
  }
  if (removed === 1) {
    return {
      title: team === "red" ? "Takeout! Blue stone removed"
        : "Blue removes your stone",
      detail: count.team ? `${teamName(count.team)} counts ${count.count}.`
        : "The house is clear.",
    };
  }
  if (count.team === team && deliveredInHouse) {
    return {
      title: `${teamName(team)} counts ${count.count}`,
      detail: count.count > 1 ? "That is a scoring position to protect."
        : "Shot stone sits in the house.",
    };
  }
  const guard = match.stones.some((s) => s.team === team && isGuard(s) &&
    !liveKeys(before).includes(`${s.team}:${s.x.toFixed(2)}:${s.y.toFixed(2)}`));
  if (guard) {
    return {
      title: "Guard set",
      detail: "The next draw has cover to curl behind.",
    };
  }
  return {
    title: count.team ? `${teamName(count.team)} still counts ${count.count}`
      : "No score yet",
    detail: "The end is still there to be planned.",
  };
}
