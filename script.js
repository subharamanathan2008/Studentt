"use strict";

(() => {
  const STORAGE_KEY = "classtrack-attendance-v1";
  const state = loadState();
  const draft = {};
  const elements = {
    date: document.getElementById("attendance-date"),
    attendanceList: document.getElementById("attendance-list"),
    saveAttendance: document.getElementById("save-attendance"),
    saveHint: document.getElementById("save-hint"),
    totalStudents: document.getElementById("total-students"),
    presentToday: document.getElementById("present-today"),
    absentToday: document.getElementById("absent-today"),
    presentCaption: document.getElementById("present-caption"),
    absentCaption: document.getElementById("absent-caption"),
    workingDays: document.getElementById("working-days"),
    markingDateLabel: document.getElementById("marking-date-label"),
    reportDate: document.getElementById("report-date"),
    todayRate: document.getElementById("today-rate"),
    todayProgress: document.getElementById("today-progress"),
    rateCaption: document.getElementById("rate-caption"),
    summaryPresent: document.getElementById("summary-present"),
    summaryAbsent: document.getElementById("summary-absent"),
    summaryPending: document.getElementById("summary-pending"),
    reportTip: document.getElementById("report-tip"),
    rosterCount: document.getElementById("roster-count"),
    studentSearch: document.getElementById("student-search"),
    studentTableBody: document.getElementById("student-table-body"),
    emptyState: document.getElementById("empty-state"),
    emptyTitle: document.getElementById("empty-title"),
    emptyCopy: document.getElementById("empty-copy"),
    addStudentForm: document.getElementById("add-student-form"),
    studentName: document.getElementById("student-name"),
    registerNumber: document.getElementById("register-number"),
    toast: document.getElementById("toast")
  };
  let toastTimer;

  function localDateString(date) {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }

  function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00`);
    return !Number.isNaN(parsed.getTime()) && localDateString(parsed) === value;
  }

  function loadState() {
    const emptyState = { students: [], attendance: {}, workingDays: [] };
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return emptyState;
      const parsed = JSON.parse(saved);
      if (!parsed || !Array.isArray(parsed.students) || !parsed.attendance || typeof parsed.attendance !== "object") {
        throw new Error("Saved attendance data has an invalid format.");
      }

      const students = parsed.students
        .filter((student) => student && typeof student.id === "string" && typeof student.name === "string" && typeof student.registerNumber === "string")
        .map((student) => ({ id: student.id, name: student.name, registerNumber: student.registerNumber }));
      const attendance = {};
      Object.entries(parsed.attendance).forEach(([date, entries]) => {
        if (!isValidDate(date) || !entries || typeof entries !== "object") return;
        const validEntries = {};
        Object.entries(entries).forEach(([studentId, status]) => {
          if (status === "present" || status === "absent") validEntries[studentId] = status;
        });
        if (Object.keys(validEntries).length) attendance[date] = validEntries;
      });
      const workingDays = Array.isArray(parsed.workingDays)
        ? [...new Set(parsed.workingDays.filter((date) => isValidDate(date) && attendance[date]))]
        : Object.keys(attendance);
      return { students, attendance, workingDays };
    } catch (error) {
      console.error("Could not load saved attendance data:", error);
      window.setTimeout(() => showToast("Saved data could not be read. New changes may replace it.", true), 0);
      return emptyState;
    }
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      console.error("Could not save attendance data:", error);
      showToast("Could not save data in this browser. Check available storage.", true);
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function initials(name) {
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
  }

  function formatDate(dateString, options) {
    if (!isValidDate(dateString)) return "Select a date";
    return new Intl.DateTimeFormat(undefined, options).format(new Date(`${dateString}T00:00:00`));
  }

  function showToast(message, isError) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.toggle("error", Boolean(isError));
    elements.toast.classList.add("show");
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), 2800);
  }

  function getCurrentStatuses() {
    const date = elements.date.value;
    return draft[date] || state.attendance[date] || {};
  }

  function renderAttendanceList() {
    const statuses = getCurrentStatuses();
    if (state.students.length === 0) {
      elements.attendanceList.innerHTML = '<div class="empty-list">Add students to your roster to start marking attendance.</div>';
      return;
    }

    elements.attendanceList.innerHTML = state.students.map((student, index) => {
      const status = statuses[student.id];
      return `<div class="attendance-row">
        <div class="student-identity">
          <span class="student-avatar tone-${index % 5}">${escapeHtml(initials(student.name))}</span>
          <span><span class="student-name-text">${escapeHtml(student.name)}</span><span class="student-reg-text">${escapeHtml(student.registerNumber)}</span></span>
        </div>
        <div class="status-actions" role="group" aria-label="Attendance for ${escapeHtml(student.name)}">
          <button class="status-button ${status === "present" ? "selected-present" : ""}" type="button" data-student-id="${escapeHtml(student.id)}" data-status="present" aria-pressed="${status === "present"}">Present</button>
          <button class="status-button ${status === "absent" ? "selected-absent" : ""}" type="button" data-student-id="${escapeHtml(student.id)}" data-status="absent" aria-pressed="${status === "absent"}">Absent</button>
        </div>
      </div>`;
    }).join("");
  }

  function renderStats() {
    const date = elements.date.value;
    const statuses = getCurrentStatuses();
    const present = Object.values(statuses).filter((status) => status === "present").length;
    const absent = Object.values(statuses).filter((status) => status === "absent").length;
    const pending = Math.max(0, state.students.length - present - absent);
    const marked = present + absent;
    const rate = state.students.length ? Math.round((present / state.students.length) * 100) : 0;
    const isSaved = Boolean(state.attendance[date] && state.workingDays.includes(date) && !draft[date]);

    elements.totalStudents.textContent = String(state.students.length);
    elements.presentToday.textContent = String(present);
    elements.absentToday.textContent = String(absent);
    elements.presentCaption.textContent = isSaved ? "Saved for selected day" : "Marked for selected day";
    elements.absentCaption.textContent = isSaved ? "Saved for selected day" : "Marked for selected day";
    elements.workingDays.textContent = String(state.workingDays.length);
    elements.reportDate.textContent = formatDate(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    elements.todayRate.textContent = `${rate}%`;
    elements.todayProgress.style.width = `${rate}%`;
    elements.rateCaption.textContent = state.students.length
      ? `${present} of ${state.students.length} students marked present${pending ? ` · ${pending} not marked` : ""}`
      : "Add students to see your class attendance rate.";
    elements.summaryPresent.textContent = `${present} ${present === 1 ? "student" : "students"}`;
    elements.summaryAbsent.textContent = `${absent} ${absent === 1 ? "student" : "students"}`;
    elements.summaryPending.textContent = `${pending} ${pending === 1 ? "student" : "students"}`;
    elements.reportTip.textContent = state.workingDays.length
      ? `Your class has ${state.workingDays.length} saved ${state.workingDays.length === 1 ? "working day" : "working days"} in its attendance history.`
      : "Your attendance history is kept safely in this browser.";
    elements.markingDateLabel.textContent = `Attendance for ${formatDate(date, { month: "short", day: "numeric", year: "numeric" })}`;

    const complete = state.students.length > 0 && marked === state.students.length;
    elements.saveAttendance.disabled = !complete;
    elements.saveHint.textContent = state.students.length === 0
      ? "Add students to your roster before taking attendance."
      : complete
        ? (isSaved ? "All students marked. Save to update this register." : "Everyone is marked and ready to save.")
        : `${pending} ${pending === 1 ? "student still needs" : "students still need"} a status.`;
  }

  function renderTable() {
    const query = elements.studentSearch.value.trim().toLocaleLowerCase();
    const matches = state.students.filter((student) =>
      student.name.toLocaleLowerCase().includes(query) || student.registerNumber.toLocaleLowerCase().includes(query)
    );
    elements.rosterCount.textContent = String(state.students.length);
    elements.studentTableBody.innerHTML = matches.map((student, index) => {
      const presentDays = state.workingDays.reduce((count, date) =>
        count + (state.attendance[date] && state.attendance[date][student.id] === "present" ? 1 : 0), 0
      );
      const absentDays = state.workingDays.length - presentDays;
      const percentage = state.workingDays.length ? Math.round((presentDays / state.workingDays.length) * 100) : 0;
      return `<tr>
        <td><div class="table-student"><span class="student-avatar tone-${index % 5}">${escapeHtml(initials(student.name))}</span><span class="table-student-name">${escapeHtml(student.name)}</span></div></td>
        <td class="register-cell">${escapeHtml(student.registerNumber)}</td>
        <td class="days-cell">${presentDays} days</td>
        <td class="days-cell">${absentDays} days</td>
        <td><div class="percent-wrap"><span class="percent-track"><span style="width:${percentage}%"></span></span><span class="percent-number">${percentage}%</span></div></td>
      </tr>`;
    }).join("");
    const hasMatches = matches.length > 0;
    elements.emptyState.classList.toggle("visible", !hasMatches);
    if (!hasMatches) {
      const searching = Boolean(query) && state.students.length > 0;
      elements.emptyTitle.textContent = searching ? "No students found" : "Your class starts here";
      elements.emptyCopy.textContent = searching ? "Try a different name or register number." : "Add your first student above to start taking attendance.";
    }
  }

  function render() {
    renderAttendanceList();
    renderStats();
    renderTable();
  }

  elements.addStudentForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = elements.studentName.value.trim();
    const registerNumber = elements.registerNumber.value.trim();
    if (!name || !registerNumber) {
      showToast("Enter both a student name and register number.", true);
      return;
    }
    const duplicate = state.students.some((student) => student.registerNumber.toLocaleLowerCase() === registerNumber.toLocaleLowerCase());
    if (duplicate) {
      elements.registerNumber.setCustomValidity("This register number is already in the roster.");
      elements.registerNumber.reportValidity();
      elements.registerNumber.setCustomValidity("");
      return;
    }

    state.students.push({
      id: `student-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      registerNumber
    });
    if (!persistState()) {
      state.students.pop();
      render();
      return;
    }
    elements.addStudentForm.reset();
    render();
    showToast(`${name} was added to the class.`);
    elements.studentName.focus();
  });

  elements.attendanceList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-student-id][data-status]");
    if (!button) return;
    const student = state.students.find((item) => item.id === button.dataset.studentId);
    if (!student) return;
    const date = elements.date.value;
    draft[date] = { ...getCurrentStatuses(), [student.id]: button.dataset.status };
    render();
  });

  document.querySelectorAll("[data-mark-all]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!state.students.length) {
        showToast("Add students before marking the class.", true);
        return;
      }
      const status = button.dataset.markAll;
      draft[elements.date.value] = Object.fromEntries(state.students.map((student) => [student.id, status]));
      render();
    });
  });

  elements.saveAttendance.addEventListener("click", () => {
    const date = elements.date.value;
    const statuses = getCurrentStatuses();
    if (!isValidDate(date) || state.students.some((student) => !statuses[student.id])) {
      showToast("Mark every student before saving attendance.", true);
      return;
    }
    const previousRecord = state.attendance[date];
    const wasWorkingDay = state.workingDays.includes(date);
    state.attendance[date] = { ...statuses };
    if (!wasWorkingDay) state.workingDays.push(date);
    if (!persistState()) {
      if (previousRecord) state.attendance[date] = previousRecord;
      else delete state.attendance[date];
      if (!wasWorkingDay) state.workingDays = state.workingDays.filter((workingDate) => workingDate !== date);
      render();
      return;
    }
    delete draft[date];
    render();
    showToast(`Attendance saved for ${formatDate(date, { month: "short", day: "numeric" })}.`);
  });

  elements.date.addEventListener("change", () => {
    if (!isValidDate(elements.date.value)) {
      elements.date.value = localDateString(new Date());
      showToast("Choose a valid attendance date.", true);
    }
    render();
  });
  elements.studentSearch.addEventListener("input", renderTable);
  document.getElementById("today-label").textContent = formatDate(localDateString(new Date()), { weekday: "short", month: "short", day: "numeric" });
  elements.date.value = localDateString(new Date());
  render();
})();