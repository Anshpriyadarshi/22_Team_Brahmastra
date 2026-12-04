/*
  grouping.js
  Puts compatible employees together so they can share one cab.

  Two employees are compatible when they:
    1. both need transport,
    2. work the same shift,
    3. go to the same workplace,
    4. live close to each other (within groupRadiusKm of the group's first member).

  Steps (deterministic, no randomness):
    a. Filter employees who need transport and have valid data.
    b. Partition them by "shift + workplace".
    c. Inside a partition, sort by distance from the workplace, farthest first.
       Far employees have the longest rides, so we plan around them first.
    d. Take the first ungrouped employee as the seed. Add the nearest ungrouped
       employees that are inside the radius, until the group reaches maxGroupSize.
    e. Repeat until everyone in the partition has a group.

  Output: { groups, unallocated, notRequired }
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.grouping = (function () {
  function groupEmployees(employees, shifts, workplaces, options) {
    var radiusKm = options.groupRadiusKm || 3.5;
    var maxGroupSize = options.maxGroupSize || 6;
    var shiftById = CS.utils.byId(shifts);
    var workplaceById = CS.utils.byId(workplaces);

    var unallocated = [];   // { employeeId, reason }
    var notRequired = [];   // employee ids who do not need a cab
    var partitions = {};    // "S1|W1" -> [employee, ...]

    employees.forEach(function (emp) {
      if (!emp.transportRequired) { notRequired.push(emp.id); return; }
      if (!CS.utils.isValidCoord(emp.lat, emp.lng)) {
        unallocated.push({ employeeId: emp.id, reason: "Pickup location is missing or invalid. Add a valid pickup location." });
        return;
      }
      if (!shiftById[emp.shiftId]) {
        unallocated.push({ employeeId: emp.id, reason: "No shift is assigned. Assign a shift." });
        return;
      }
      if (!workplaceById[emp.workplaceId]) {
        unallocated.push({ employeeId: emp.id, reason: "No workplace is assigned. Assign a workplace." });
        return;
      }
      var key = emp.shiftId + "|" + emp.workplaceId;
      (partitions[key] = partitions[key] || []).push(emp);
    });

    var groups = [];
    Object.keys(partitions).sort().forEach(function (key) {
      var members = partitions[key];
      var shiftId = key.split("|")[0], workplaceId = key.split("|")[1];
      var workplace = workplaceById[workplaceId];

      // c. farthest from the workplace first (ties broken by id so output is stable)
      members.forEach(function (m) { m._distToWork = CS.distance.haversineKm(m, workplace); });
      members.sort(function (a, b) { return (b._distToWork - a._distToWork) || (a.id < b.id ? -1 : 1); });

      // Employees at exactly the same point form one "unit" so they always ride together.
      var units = [], unitByKey = {};
      members.forEach(function (m) {
        var key = m.lat.toFixed(5) + "," + m.lng.toFixed(5);
        if (!unitByKey[key] || unitByKey[key].length >= maxGroupSize) { unitByKey[key] = []; units.push(unitByKey[key]); }
        unitByKey[key].push(m);
      });

      var used = [];
      var counter = 1;
      for (var i = 0; i < units.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        var seed = units[i][0];
        var group = units[i].slice();

        // d. nearest ungrouped neighbours inside the radius
        var neighbours = [];
        for (var j = 0; j < units.length; j++) {
          if (used[j]) continue;
          var d = CS.distance.haversineKm(seed, units[j][0]);
          if (d <= radiusKm) neighbours.push({ index: j, d: d });
        }
        neighbours.sort(function (a, b) { return (a.d - b.d) || (units[a.index][0].id < units[b.index][0].id ? -1 : 1); });
        for (var k = 0; k < neighbours.length && group.length < maxGroupSize; k++) {
          var unit = units[neighbours[k].index];
          if (group.length + unit.length > maxGroupSize) continue;
          group = group.concat(unit);
          used[neighbours[k].index] = true;
        }

        var spread = 0;
        group.forEach(function (g) { spread = Math.max(spread, CS.distance.haversineKm(seed, g)); });
        groups.push({
          id: "G-" + shiftId + "-" + workplaceId + "-" + String(counter++).padStart(2, "0"),
          shiftId: shiftId,
          workplaceId: workplaceId,
          memberIds: group.map(function (g) { return g.id; }),
          spreadKm: Math.round(spread * 100) / 100,
          reason: "Same shift, same workplace, pickups within " + CS.utils.formatKm(spread) + " of each other."
        });
      }
      members.forEach(function (m) { delete m._distToWork; });
    });

    return { groups: groups, unallocated: unallocated, notRequired: notRequired };
  }

  return { groupEmployees: groupEmployees };
})();
