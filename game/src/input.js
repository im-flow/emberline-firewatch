// Emberline Firewatch — keyboard and mouse input.
// One job: turn keys and clicks into the game's input state.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});

  function makeInput() {
    var keys = {};
    var input = {
      pitchUp: false, pitchDown: false,
      rollLeft: false, rollRight: false,
      throttleUp: false, throttleDown: false,
      drop: false,
      // Edge-triggered actions, consumed once by the game each frame.
      pressed: {},
      mouse: { x: 0, y: 0, clicked: false }
    };

    function keyName(e) {
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") return "pitchUp";
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") return "pitchDown";
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") return "rollLeft";
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") return "rollRight";
      if (e.key === " ") return "drop";
      return null;
    }

    function isThrottleKey(e) {
      // W/S double as throttle on the ground and pitch in the air; the game
      // decides which by whether the aircraft is airborne.
      return e.key === "w" || e.key === "W" || e.key === "s" || e.key === "S";
    }

    window.addEventListener("keydown", function (e) {
      var name = keyName(e);
      if (name === "drop") { input.drop = true; }
      if (name) { keys[name] = true; e.preventDefault(); }
      if (e.key === "p" || e.key === "P" || e.key === "Escape") input.pressed.pause = true;
      if (e.key === "r" || e.key === "R") input.pressed.restart = true;
      if (e.key === "Enter") input.pressed.confirm = true;
    });
    window.addEventListener("keyup", function (e) {
      var name = keyName(e);
      if (name === "drop") { input.drop = false; }
      if (name) { keys[name] = false; }
    });
    window.addEventListener("blur", function () {
      for (var k in keys) keys[k] = false;
      input.drop = false;
    });

    input.poll = function (airborne) {
      // In the air W/S (and Up/Down) are pitch; on the ground they are throttle.
      input.pitchUp = !!keys.pitchUp && airborne;
      input.pitchDown = !!keys.pitchDown && airborne;
      input.throttleUp = !!keys.pitchUp && !airborne;
      input.throttleDown = !!keys.pitchDown && !airborne;
      input.rollLeft = !!keys.rollLeft;
      input.rollRight = !!keys.rollRight;
    };
    input.consumePressed = function () {
      var p = input.pressed;
      input.pressed = {};
      return p;
    };
    input.attachCanvas = function (canvas) {
      canvas.addEventListener("mousemove", function (e) {
        var r = canvas.getBoundingClientRect();
        input.mouse.x = e.clientX - r.left;
        input.mouse.y = e.clientY - r.top;
      });
      canvas.addEventListener("click", function (e) {
        var r = canvas.getBoundingClientRect();
        input.mouse.x = e.clientX - r.left;
        input.mouse.y = e.clientY - r.top;
        input.mouse.clicked = true;
      });
    };
    return input;
  }

  EF.Input = { makeInput: makeInput };
})();
