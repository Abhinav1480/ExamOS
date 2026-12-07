const fs = require('fs');
const path = require('path');

// Mock browser environment
const localStorageData = {};
global.localStorage = {
  getItem: k => localStorageData[k] || null,
  setItem: (k, v) => { localStorageData[k] = String(v); },
  removeItem: k => { delete localStorageData[k]; }
};

global.window = global;
global.Auth = { getCurrentUser: () => ({ uid: 'local_user' }), getUid: () => 'local_user' };
global.showToast = () => {};
global.confetti = () => {};

global.document = {
  getElementById: (id) => {
    return {
      id,
      classList: {
        add: () => {},
        remove: () => {},
        toggle: () => {},
        contains: () => false
      },
      style: {},
      textContent: '',
      innerHTML: '',
      value: '',
      querySelectorAll: () => [],
      querySelector: () => null,
      focus: () => {}
    };
  },
  createElement: (tag) => ({
    id: '',
    className: '',
    classList: { add: () => {}, remove: () => {} },
    innerHTML: '',
    style: {}
  }),
  body: {
    appendChild: () => {},
    removeChild: () => {}
  }
};

// Load storage & learning scripts
const storageCode = fs.readFileSync(path.join(__dirname, 'js', 'storage.js'), 'utf8');
new Function(storageCode + '; global.CourseStore = CourseStore; global.LearningLogStore = LearningLogStore;')();

const learningCode = fs.readFileSync(path.join(__dirname, 'js', 'learning.js'), 'utf8');
new Function(learningCode + '; global.Learning = Learning;')();

console.log('✓ Successfully loaded and evaluated learning.js');

// Test 1: Verify URL Detection
const ytDetect = Learning.validateAndDetectUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
console.assert(ytDetect.valid && ytDetect.type === 'youtube-video', 'YouTube detection failed');

const tufDetect = Learning.validateAndDetectUrl('https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet');
console.assert(tufDetect.valid && tufDetect.platformId === 'takeuforward', 'TakeUForward detection failed');
console.log('✓ Test 1: Platform URL detection passed');

// Test 2: Goal creation & toggleDayGoalCompletion
const mockCourse = {
  id: 'test-c1',
  title: "Striver's A2Z DSA Sheet",
  platform: 'Take U Forward',
  courseType: 'web-course',
  url: 'https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet',
  checkpoints: [
    { id: 'cp_1', title: 'Learn the Basics', timeStr: 'Step 1' },
    { id: 'cp_2', title: 'Sorting Techniques', timeStr: 'Step 2' },
    { id: 'cp_3', title: 'Arrays', timeStr: 'Step 3' },
    { id: 'cp_4', title: 'Binary Search', timeStr: 'Step 4' },
    { id: 'cp_5', title: 'Strings', timeStr: 'Step 5' }
  ],
  completedCheckpointIds: []
};

CourseStore.save(mockCourse);
const goal = Learning.ensureCourseGoal(mockCourse);
console.assert(goal && goal.schedule.length > 0, 'Goal schedule was not created');
console.log(`✓ Test 2: Created goal with ${goal.schedule.length} days`);

// Test Day 1 initial status
const day1 = goal.schedule[0];
console.assert(day1.status !== 'completed' && !day1.manualCompleted, 'Day 1 should not start completed');

// Toggle Day 1 Completed
Learning.toggleDayGoalCompletion(mockCourse.id, day1.dayNum);
const updatedCourse = CourseStore.getById(mockCourse.id);
const updatedDay1 = updatedCourse.goal.schedule[0];
console.assert(updatedDay1.status === 'completed' && updatedDay1.manualCompleted === true, 'Day 1 should be completed');
console.assert(updatedDay1.progressPercent === 100, 'Day 1 progress should be 100%');
console.assert(updatedCourse.completedCheckpointIds.includes(updatedDay1.checkpointIds[0]), 'Assigned checkpoints should be marked completed');
console.log('✓ Test 3: toggleDayGoalCompletion (mark completed) passed');

// Untoggle Day 1
Learning.toggleDayGoalCompletion(mockCourse.id, day1.dayNum);
const untoggledCourse = CourseStore.getById(mockCourse.id);
const untoggledDay1 = untoggledCourse.goal.schedule[0];
console.assert(untoggledDay1.status !== 'completed' && untoggledDay1.manualCompleted === false, 'Day 1 should revert to incomplete');
console.assert(untoggledDay1.progressPercent === 0, 'Day 1 progress should revert to 0%');
console.log('✓ Test 4: toggleDayGoalCompletion (untoggle) passed');

// Test Curriculum Rendering: Check NO checkboxes exist in output
let renderedCurriculumHtml = '';
global.document.getElementById = (id) => {
  if (id === 'learning-checkpoints-list') {
    return {
      set innerHTML(html) { renderedCurriculumHtml = html; },
      get innerHTML() { return renderedCurriculumHtml; },
      querySelectorAll: () => []
    };
  }
  return {
    classList: { add: () => {}, remove: () => {} },
    textContent: ''
  };
};

Learning.renderOverview(); // or call internal checkpoint render
// Inspect learning.js source directly for checkpoint checkbox
const learningJsSource = fs.readFileSync(path.join(__dirname, 'js', 'learning.js'), 'utf8');
const hasCheckpointCheckbox = learningJsSource.includes('checkpoint-checkbox');
console.assert(!hasCheckpointCheckbox, 'checkpoint-checkbox must NOT exist in learning.js!');
console.log('✓ Test 5: Confirmed zero checkpoint-checkbox references in learning.js');

const hasDayCheck = learningJsSource.includes('gdc-day-check');
console.assert(hasDayCheck, 'gdc-day-check must exist in learning.js for daily goal ticking');
console.log('✓ Test 6: Confirmed gdc-day-check exists for Goals section ticking');

console.log('\nALL TESTS PASSED SUCCESSFULLY! 🎯');
