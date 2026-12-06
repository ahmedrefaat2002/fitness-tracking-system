const storageKey = "fitnessTrackerData";
const today = toDateKey(new Date());
const statusMessage = document.getElementById("appStatus");
const workoutForm = document.getElementById("workoutForm");
const mealForm = document.getElementById("mealForm");
const goalsForm = document.getElementById("goalsForm");
const progressDate = document.getElementById("progressDate");
const chartCanvas = document.getElementById("weeklyChart");

const defaultGoals = {
    activityMinutes: 30,
    foodCalories: 2000,
    proteinGrams: 100
};

function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function isValidDateKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00`);
    return !Number.isNaN(date.getTime()) && toDateKey(date) === value;
}

function isValidWorkout(entry) {
    return entry &&
        typeof entry.id === "string" &&
        typeof entry.name === "string" &&
        isValidDateKey(entry.date) &&
        Number.isFinite(entry.duration) &&
        entry.duration > 0 &&
        Number.isFinite(entry.calories) &&
        entry.calories >= 0 &&
        Number.isFinite(entry.createdAt);
}

function isValidMeal(entry) {
    return entry &&
        typeof entry.id === "string" &&
        typeof entry.name === "string" &&
        typeof entry.mealType === "string" &&
        isValidDateKey(entry.date) &&
        Number.isFinite(entry.calories) &&
        entry.calories >= 0 &&
        Number.isFinite(entry.protein) &&
        entry.protein >= 0 &&
        Number.isFinite(entry.createdAt);
}

function announce(message, isError) {
    statusMessage.textContent = message;
    statusMessage.classList.toggle("is-error", Boolean(isError));
}

function readSavedData() {
    try {
        const saved = localStorage.getItem(storageKey);

        if (!saved) {
            return { workouts: [], meals: [], goals: { ...defaultGoals } };
        }

        const data = JSON.parse(saved);
        const validGoals = data &&
            data.goals &&
            Number.isFinite(data.goals.activityMinutes) &&
            data.goals.activityMinutes > 0 &&
            Number.isFinite(data.goals.foodCalories) &&
            data.goals.foodCalories > 0 &&
            Number.isFinite(data.goals.proteinGrams) &&
            data.goals.proteinGrams > 0;

        if (
            !data ||
            !Array.isArray(data.workouts) ||
            !data.workouts.every(isValidWorkout) ||
            !Array.isArray(data.meals) ||
            !data.meals.every(isValidMeal) ||
            !validGoals
        ) {
            throw new Error("Saved fitness data has an unexpected format.");
        }

        return data;
    } catch (error) {
        console.error("Could not load saved fitness data.", error);
        announce("Saved data could not be loaded. New entries will start a fresh log.", true);
        return { workouts: [], meals: [], goals: { ...defaultGoals } };
    }
}

const savedData = readSavedData();
let workouts = savedData.workouts;
let meals = savedData.meals;
let goals = savedData.goals;
let weeklyChart = null;

function saveData() {
    try {
        localStorage.setItem(storageKey, JSON.stringify({ workouts, meals, goals }));
        return true;
    } catch (error) {
        console.error("Could not save fitness data in this browser.", error);
        announce("Your changes are shown, but could not be saved in this browser.", true);
        return false;
    }
}

function createId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatNumber(value) {
    return new Intl.NumberFormat().format(value);
}

function formatDate(value) {
    return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric"
    });
}

function renderList(list, entries, describeEntry) {
    list.textContent = "";
    const recentEntries = entries
        .slice()
        .sort((first, second) => second.createdAt - first.createdAt)
        .slice(0, 8);

    if (recentEntries.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.className = "empty-state";
        emptyItem.textContent = "No entries yet. Add one above to get started.";
        list.appendChild(emptyItem);
        return;
    }

    recentEntries.forEach((entry) => {
        const item = document.createElement("li");
        item.className = "entry-item";

        const details = document.createElement("div");
        details.className = "entry-details";

        const name = document.createElement("strong");
        name.textContent = entry.name;

        const summary = document.createElement("span");
        summary.textContent = describeEntry(entry);

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "remove-entry";
        removeButton.dataset.remove = entry.id;
        removeButton.setAttribute("aria-label", `Remove ${entry.name}`);
        removeButton.textContent = "Remove";

        details.append(name, summary);
        item.append(details, removeButton);
        list.appendChild(item);
    });
}

function updateProgress() {
    const selectedDate = progressDate.value || today;
    const dailyWorkouts = workouts.filter((entry) => entry.date === selectedDate);
    const dailyMeals = meals.filter((entry) => entry.date === selectedDate);
    const workoutMinutes = dailyWorkouts.reduce((total, entry) => total + entry.duration, 0);
    const caloriesBurned = dailyWorkouts.reduce((total, entry) => total + entry.calories, 0);
    const caloriesEaten = dailyMeals.reduce((total, entry) => total + entry.calories, 0);
    const proteinEaten = dailyMeals.reduce((total, entry) => total + entry.protein, 0);

    document.getElementById("workoutCount").textContent = formatNumber(dailyWorkouts.length);
    document.getElementById("workoutMinutes").textContent = formatNumber(workoutMinutes);
    document.getElementById("caloriesBurned").textContent = formatNumber(caloriesBurned);
    document.getElementById("caloriesEaten").textContent = formatNumber(caloriesEaten);
    document.getElementById("proteinEaten").textContent = formatNumber(proteinEaten);

    updateGoalProgress("activity", workoutMinutes, goals.activityMinutes, "min");
    updateGoalProgress("calorie", caloriesEaten, goals.foodCalories, "kcal");
    updateGoalProgress("protein", proteinEaten, goals.proteinGrams, "g");
    renderChart(selectedDate);
}

function updateGoalProgress(name, current, target, unit) {
    const percentage = Math.min(Math.round((current / target) * 100), 100);
    const bar = document.getElementById(`${name}GoalBar`);
    const track = bar.parentElement;

    bar.style.width = `${percentage}%`;
    track.setAttribute("aria-valuenow", String(percentage));
    document.getElementById(`${name}GoalText`).textContent = `${formatNumber(target)} ${unit}`;
    document.getElementById(`${name}GoalSummary`).textContent =
        `${formatNumber(current)} of ${formatNumber(target)} ${unit}`;
}

function renderChart(endDate) {
    if (!window.Chart) {
        announce("The weekly chart could not load. Check your internet connection and reload.", true);
        return;
    }

    const styles = getComputedStyle(document.documentElement);
    const chartTheme = {
        bar: styles.getPropertyValue("--chart-bar").trim(),
        hover: styles.getPropertyValue("--chart-hover").trim(),
        text: styles.getPropertyValue("--chart-text").trim(),
        grid: styles.getPropertyValue("--chart-grid").trim(),
        tooltip: styles.getPropertyValue("--chart-tooltip").trim(),
        tooltipText: styles.getPropertyValue("--chart-tooltip-text").trim()
    };
    const chartEnd = new Date(`${endDate}T00:00:00`);
    const labels = [];
    const values = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
        const day = new Date(chartEnd);
        day.setDate(day.getDate() - offset);
        const key = toDateKey(day);

        labels.push(day.toLocaleDateString(undefined, { weekday: "short" }));
        values.push(
            workouts
                .filter((entry) => entry.date === key)
                .reduce((total, entry) => total + entry.duration, 0)
        );
    }

    if (!weeklyChart) {
        weeklyChart = new window.Chart(chartCanvas, {
            type: "bar",
            data: {
                labels,
                datasets: [{
                    label: "Workout minutes",
                    data: values,
                    backgroundColor: chartTheme.bar,
                    hoverBackgroundColor: chartTheme.hover,
                    borderRadius: 8,
                    maxBarThickness: 42
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: chartTheme.tooltip,
                        titleColor: chartTheme.tooltipText,
                        bodyColor: chartTheme.tooltipText,
                        callbacks: {
                            label: (context) => `${context.parsed.y} workout minutes`
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: chartTheme.text }
                    },
                    y: {
                        beginAtZero: true,
                        ticks: { precision: 0, color: chartTheme.text },
                        grid: { color: chartTheme.grid }
                    }
                }
            }
        });
        return;
    }

    weeklyChart.data.labels = labels;
    weeklyChart.data.datasets[0].data = values;
    weeklyChart.data.datasets[0].backgroundColor = chartTheme.bar;
    weeklyChart.data.datasets[0].hoverBackgroundColor = chartTheme.hover;
    weeklyChart.options.scales.x.ticks.color = chartTheme.text;
    weeklyChart.options.scales.y.ticks.color = chartTheme.text;
    weeklyChart.options.scales.y.grid.color = chartTheme.grid;
    weeklyChart.options.plugins.tooltip.backgroundColor = chartTheme.tooltip;
    weeklyChart.options.plugins.tooltip.titleColor = chartTheme.tooltipText;
    weeklyChart.options.plugins.tooltip.bodyColor = chartTheme.tooltipText;
    weeklyChart.update();
}

function render() {
    renderList(
        document.getElementById("workoutList"),
        workouts,
        (entry) => `${formatDate(entry.date)} | ${entry.duration} min | ${formatNumber(entry.calories)} kcal burned`
    );
    renderList(
        document.getElementById("mealList"),
        meals,
        (entry) => `${formatDate(entry.date)} | ${entry.mealType} | ${formatNumber(entry.calories)} kcal | ${formatNumber(entry.protein)} g protein`
    );
    document.getElementById("activityGoal").value = goals.activityMinutes;
    document.getElementById("calorieGoal").value = goals.foodCalories;
    document.getElementById("proteinGoal").value = goals.proteinGrams;
    updateProgress();
}

function removeEntry(list, collection, id) {
    const entry = collection.find((item) => item.id === id);
    if (!entry) {
        return;
    }

    const updatedEntries = collection.filter((item) => item.id !== id);
    if (list === "workout") {
        workouts = updatedEntries;
    } else {
        meals = updatedEntries;
    }

    const saved = saveData();
    render();
    if (saved) {
        announce(`${entry.name} removed.`);
    }
}

workoutForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!workoutForm.reportValidity()) {
        return;
    }

    const formData = new FormData(workoutForm);
    const name = String(formData.get("exercise")).trim();
    if (!name) {
        announce("Enter an exercise name before saving.", true);
        return;
    }

    workouts.push({
        id: createId(),
        name,
        duration: Number(formData.get("duration")),
        calories: Number(formData.get("calories")),
        date: String(formData.get("date")),
        createdAt: Date.now()
    });

    const saved = saveData();
    workoutForm.reset();
    document.getElementById("workoutDate").value = today;
    render();
    if (saved) {
        announce("Workout added to your log.");
    }
});

mealForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!mealForm.reportValidity()) {
        return;
    }

    const formData = new FormData(mealForm);
    const name = String(formData.get("food")).trim();
    if (!name) {
        announce("Enter a food name before saving.", true);
        return;
    }

    meals.push({
        id: createId(),
        name,
        mealType: String(formData.get("mealType")),
        calories: Number(formData.get("calories")),
        protein: Number(formData.get("protein")),
        date: String(formData.get("date")),
        createdAt: Date.now()
    });

    const saved = saveData();
    mealForm.reset();
    document.getElementById("mealDate").value = today;
    render();
    if (saved) {
        announce("Meal added to your food log.");
    }
});

goalsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!goalsForm.reportValidity()) {
        return;
    }

    const formData = new FormData(goalsForm);
    goals = {
        activityMinutes: Number(formData.get("activityGoal")),
        foodCalories: Number(formData.get("calorieGoal")),
        proteinGrams: Number(formData.get("proteinGoal"))
    };

    const saved = saveData();
    render();
    if (saved) {
        announce("Daily goals saved.");
    }
});

document.getElementById("workoutList").addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-remove]") : null;
    if (button) {
        removeEntry("workout", workouts, button.dataset.remove);
    }
});

document.getElementById("mealList").addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-remove]") : null;
    if (button) {
        removeEntry("meal", meals, button.dataset.remove);
    }
});

progressDate.addEventListener("change", updateProgress);
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    renderChart(progressDate.value || today);
});
progressDate.value = today;
document.getElementById("workoutDate").value = today;
document.getElementById("mealDate").value = today;
render();
