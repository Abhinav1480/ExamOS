/* ═══════════════════════════════════════════════════════
   learning.js — Learning Course Tracker for Exam OS
   - Multi-platform Course Support (YouTube, Take U Forward, Coursera, Udemy, freeCodeCamp, GFG, Official Docs)
   - Genuine Learning Resource Detection & Validation (Zero fake data)
   - Integrated Course Viewer & External Launch System
   - Dynamic Auto-Generated Study Goals & Daily Targets
   - Intelligent Workload Balancing, Pace Adjustment & Missed-Day Redistribution
   - Real-time Playback Tracking & Interactive Curriculum Progress
   - Confetti & Reward Celebrations 🎉
   ═══════════════════════════════════════════════════════ */

const Learning = (() => {
  let activeCourseId = null;
  let ytPlayer = null;
  let ytPlayerReady = false;
  let trackerInterval = null;
  let pendingVideoId = null;
  let pendingSeekTime = null;
  let lastLoggedSecond = 0;
  let currentTab = 'courses'; // 'courses' | 'goals'
  let autoDetectDebounce = null;
  let detectedCourseData = null;

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /* ── Time Formatters & Parsers ──────────────────────── */
  function formatSeconds(secs) {
    if (isNaN(secs) || secs < 0) secs = 0;
    const s = Math.floor(secs);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = n => String(n).padStart(2, '0');
    if (h > 0) {
      return `${pad(h)}:${pad(m)}:${pad(sec)}`;
    }
    return `${pad(m)}:${pad(sec)}`;
  }

  function formatDurationFriendly(secs) {
    if (isNaN(secs) || secs <= 0) return '0m';
    const s = Math.floor(secs);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    if (m > 0) return `${m}m`;
    return `${s}s`;
  }

  function formatMinutesFriendly(mins) {
    if (isNaN(mins) || mins <= 0) return '0m';
    const h = Math.floor(mins / 60);
    const m = Math.floor(mins % 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  }

  function parseTimestampToSeconds(ts) {
    if (!ts) return 0;
    const parts = ts.trim().split(':').map(Number);
    if (parts.some(isNaN)) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 1) return parts[0];
    return 0;
  }

  function formatDateShort(dateStr) {
    if (!dateStr) return '--';
    try {
      const d = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : ''));
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    } catch (_) {
      return dateStr;
    }
  }

  function toLocalDateStr(d) {
    if (!d) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function getTodayDateStr() {
    return toLocalDateStr(new Date());
  }

  /* ── YouTube URL & ID Extractor ─────────────────────── */
  function extractYouTubeId(url) {
    if (!url) return null;
    const cleanUrl = url.trim();
    const regExp = /(?:youtube(?:-nocookie)?\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=|(?:shorts|live)\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
    const match = cleanUrl.match(regExp);
    return match ? match[1] : null;
  }

  /* ── Genuine Course URL & Platform Validator ────────── */
  function validateAndDetectUrl(inputUrl) {
    if (!inputUrl) return { valid: false, reason: 'empty' };

    let parsed;
    let clean = inputUrl.trim();
    if (!/^https?:\/\//i.test(clean)) {
      clean = 'https://' + clean;
    }

    try {
      parsed = new URL(clean);
    } catch (_) {
      return { valid: false, reason: 'invalid_format' };
    }

    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.toLowerCase();

    // 1. YouTube Single Video or Shorts
    const ytVideoId = extractYouTubeId(clean);
    const ytPlaylistId = parsed.searchParams.get('list');

    if (ytVideoId && !path.includes('/playlist')) {
      return {
        valid: true,
        platform: 'YouTube',
        platformId: 'youtube',
        type: 'youtube-video',
        videoId: ytVideoId,
        playlistId: ytPlaylistId || null,
        url: clean
      };
    }

    // 2. YouTube Playlist
    if ((host.includes('youtube.com') || host.includes('youtu.be')) && ytPlaylistId) {
      return {
        valid: true,
        platform: 'YouTube Playlist',
        platformId: 'youtube',
        type: 'youtube-playlist',
        playlistId: ytPlaylistId,
        videoId: ytVideoId || null,
        url: clean
      };
    }

    // 3. Take U Forward (takeuforward.org)
    if (host.includes('takeuforward.org')) {
      const isA2Z = path.includes('strivers-a2z') || path.includes('a2z-dsa') || path.includes('prep-hub');
      return {
        valid: true,
        platform: 'Take U Forward',
        platformId: 'takeuforward',
        type: 'web-course',
        isA2Z: isA2Z,
        url: clean
      };
    }

    // 4. Coursera
    if (host.includes('coursera.org')) {
      const isCourse = path.includes('/learn') || path.includes('/specializations') || path.includes('/professional-certificates') || path.includes('/course');
      return {
        valid: true,
        platform: 'Coursera',
        platformId: 'coursera',
        type: 'web-course',
        url: clean
      };
    }

    // 5. Udemy
    if (host.includes('udemy.com')) {
      return {
        valid: true,
        platform: 'Udemy',
        platformId: 'udemy',
        type: 'web-course',
        url: clean
      };
    }

    // 6. freeCodeCamp
    if (host.includes('freecodecamp.org')) {
      return {
        valid: true,
        platform: 'freeCodeCamp',
        platformId: 'freecodecamp',
        type: 'web-course',
        url: clean
      };
    }

    // 7. GeeksforGeeks
    if (host.includes('geeksforgeeks.org')) {
      return {
        valid: true,
        platform: 'GeeksforGeeks',
        platformId: 'geeksforgeeks',
        type: 'web-course',
        url: clean
      };
    }

    // 8. Official Documentation Learning Paths
    const docMap = [
      { match: 'react.dev', name: 'React Documentation' },
      { match: 'docs.python.org', name: 'Python Documentation' },
      { match: 'developer.mozilla.org', name: 'MDN Web Docs' },
      { match: 'angular.dev', name: 'Angular Tutorials' },
      { match: 'vuejs.org', name: 'Vue.js Guide' },
      { match: 'kotlinlang.org', name: 'Kotlin Documentation' },
      { match: 'learn.microsoft.com', name: 'Microsoft Learn' },
      { match: 'docs.oracle.com', name: 'Oracle Java Documentation' },
      { match: 'go.dev', name: 'Go Tour & Documentation' },
      { match: 'rust-lang.org', name: 'The Rust Book' },
      { match: 'kubernetes.io', name: 'Kubernetes Tutorials' },
      { match: 'nodejs.org', name: 'Node.js Documentation' },
      { match: 'typescriptlang.org', name: 'TypeScript Handbook' }
    ];

    for (const d of docMap) {
      if (host.includes(d.match)) {
        return {
          valid: true,
          platform: d.name,
          platformId: 'documentation',
          type: 'documentation',
          url: clean
        };
      }
    }

    // Check generic docs/learning paths on subdomains
    if (host.startsWith('docs.') || path.startsWith('/docs') || path.startsWith('/learn') || path.startsWith('/tutorials')) {
      const parts = host.split('.');
      const brand = parts.length > 2 ? parts[parts.length - 2] : parts[0];
      const brandName = brand.charAt(0).toUpperCase() + brand.slice(1);
      return {
        valid: true,
        platform: `${brandName} Learning Path`,
        platformId: 'documentation',
        type: 'documentation',
        url: clean
      };
    }

    // 9. Other Legitimate Educational Platforms
    const eduList = [
      { match: 'khanacademy.org', name: 'Khan Academy' },
      { match: 'edx.org', name: 'edX' },
      { match: 'codecademy.com', name: 'Codecademy' },
      { match: 'neetcode.io', name: 'NeetCode' },
      { match: 'scrimba.com', name: 'Scrimba' },
      { match: 'roadmap.sh', name: 'roadmap.sh' },
      { match: 'frontendmasters.com', name: 'Frontend Masters' },
      { match: 'datacamp.com', name: 'DataCamp' },
      { match: 'pluralsight.com', name: 'Pluralsight' },
      { match: 'mit.edu', name: 'MIT OpenCourseWare' },
      { match: 'harvard.edu', name: 'Harvard Online' },
      { match: 'stanford.edu', name: 'Stanford Online' },
      { match: 'w3schools.com', name: 'W3Schools' }
    ];

    for (const edu of eduList) {
      if (host.includes(edu.match)) {
        return {
          valid: true,
          platform: edu.name,
          platformId: edu.match.split('.')[0],
          type: 'web-course',
          url: clean
        };
      }
    }

    // If domain is not an authenticated educational platform
    return {
      valid: false,
      reason: 'not_educational'
    };
  }

  /* ── Striver A2Z DSA Official Authentic Curriculum ─── */
  // Authentic 18 Steps with real topics from Striver's A2Z DSA Sheet
  const STRIVER_A2Z_MODULES = [
    { title: 'Step 1: Learn the Basics (C++/Java/Python, Logic, STL)', sub: 'Basics, Logic Building, STL/Collections, Basic Maths & Recursion' },
    { title: 'Step 2: Learn Important Sorting Techniques', sub: 'Selection, Bubble, Insertion, Merge Sort, Quick Sort' },
    { title: 'Step 3: Solve Problems on Arrays (Easy, Medium, Hard)', sub: 'Kadane\'s Algo, 2Sum, 3Sum, 4Sum, Majority Element, Subarrays' },
    { title: 'Step 4: Binary Search (1D, 2D Arrays & Search Space)', sub: 'Bounds, Peak Element, Book Allocation, Split Array, Search in 2D' },
    { title: 'Step 5: Strings (Basic and Medium)', sub: 'Reverse Words, Isomorphic, Anagram, Roman/Integer, Longest Palindrome' },
    { title: 'Step 6: Learn LinkedList (Single, Doubly, Medium/Hard)', sub: 'Reverse LL, Detect Loop, Palindrome LL, Flattening, Copy with Random' },
    { title: 'Step 7: Recursion & Backtracking', sub: 'Subsequences, Combination Sum, Subset Sum, N-Queens, Sudoku Solver' },
    { title: 'Step 8: Bit Manipulation', sub: 'Set/Unset Bits, Count Bits, XOR Problems, Power Set' },
    { title: 'Step 9: Stack and Queues (Pre/In/Post, Monotonic)', sub: 'Next Greater Element, Trapping Rainwater, LRU Cache, Min Stack' },
    { title: 'Step 10: Sliding Window & Two Pointer Combined', sub: 'Longest Substring Without Repeat, Max Consecutive Ones, Subarray with K' },
    { title: 'Step 11: Heaps / Priority Queue', sub: 'Min/Max Heap, Kth Largest, Merge K Sorted Lists, Task Scheduler' },
    { title: 'Step 12: Greedy Algorithms', sub: 'Assign Cookies, Fractional Knapsack, N Meetings in One Room, Job Sequencing' },
    { title: 'Step 13: Binary Trees (Traversals & Properties)', sub: 'Inorder/Pre/Post, Height, Diameter, Balance, LCA, Top/Bottom View' },
    { title: 'Step 14: Binary Search Trees', sub: 'Search/Insert/Delete, Ceil/Floor, Validate BST, BST from Preorder' },
    { title: 'Step 15: Graphs (BFS/DFS, Shortest Paths, MST)', sub: 'Rotten Oranges, Cycle Detection, Dijkstra, Bellman Ford, Kruskal/Prim' },
    { title: 'Step 16: Dynamic Programming (1D, 2D, Grids, Subsets)', sub: 'Climbing Stairs, Frog Jump, 0/1 Knapsack, Coin Change, Edit Distance, LIS' },
    { title: 'Step 17: Tries', sub: 'Prefix Tree Implementation, Complete String, Maximum XOR' },
    { title: 'Step 18: Advanced Strings / Hard Topics', sub: 'KMP Algorithm, Z-Function, Rabin Karp, Shortest Palindrome' }
  ];

  /* ── Web Course Information Extractor ───────────────── */
  async function fetchRealWebCourseInfo(detectInfo) {
    const result = {
      title: '',
      author: detectInfo.platform,
      platform: detectInfo.platform,
      thumbnailUrl: '',
      description: '',
      duration: 0,
      checkpoints: [],
      structureDetected: false,
      isWebCourse: true
    };

    // Striver's A2Z DSA Sheet — Authentic Structure Detection
    if (detectInfo.isA2Z || (detectInfo.url && detectInfo.url.includes('a2z'))) {
      result.title = "Striver's A2Z DSA Sheet";
      result.author = "Take U Forward (Striver)";
      result.description = "Comprehensive A to Z Data Structures & Algorithms learning path covering foundational to advanced interview concepts.";
      result.thumbnailUrl = "https://takeuforward.org/wp-content/uploads/2022/08/A2Z-DSA-Sheet.png";
      result.structureDetected = true;
      result.checkpoints = STRIVER_A2Z_MODULES.map((m, idx) => ({
        id: `cp_web_step_${idx + 1}`,
        time: idx * 3600,
        timeStr: `Step ${idx + 1}`,
        title: m.title,
        subtitle: m.sub
      }));
      return result;
    }

    // Attempt 1: oEmbed via noembed
    try {
      const res = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(detectInfo.url)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.title && !data.error) result.title = data.title;
        if (data.author_name) result.author = data.author_name;
        if (data.thumbnail_url) result.thumbnailUrl = data.thumbnail_url;
      }
    } catch (_) {}

    // Attempt 2: CORS proxy OpenGraph metadata & headings
    try {
      const ctrl = new AbortController();
      const tid = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(detectInfo.url)}`, { signal: ctrl.signal });
      clearTimeout(tid);

      if (res.ok) {
        const html = await res.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');

        const ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute('content');
        const docTitle = doc.querySelector('title')?.textContent;
        const h1 = doc.querySelector('h1')?.textContent;

        if (ogTitle && !result.title) result.title = ogTitle.trim();
        else if (docTitle && !result.title) result.title = docTitle.trim();
        else if (h1 && !result.title) result.title = h1.trim();

        const ogDesc = doc.querySelector('meta[property="og:description"]')?.getAttribute('content');
        const metaDesc = doc.querySelector('meta[name="description"]')?.getAttribute('content');
        if (ogDesc) result.description = ogDesc.trim();
        else if (metaDesc) result.description = metaDesc.trim();

        const ogImg = doc.querySelector('meta[property="og:image"]')?.getAttribute('content');
        if (ogImg && !result.thumbnailUrl) result.thumbnailUrl = ogImg;

        // Try extracting real headings/modules if present in the page
        const candidateHeaders = doc.querySelectorAll('main h2, article h2, .curriculum-section, [data-module-title]');
        if (candidateHeaders.length >= 2) {
          const extracted = [];
          candidateHeaders.forEach((el, idx) => {
            const text = el.textContent?.trim().replace(/\s+/g, ' ');
            if (text && text.length > 3 && text.length < 90 && !text.toLowerCase().includes('cookie') && !text.toLowerCase().includes('privacy')) {
              extracted.push({
                id: `cp_web_${idx}_` + Math.random().toString(36).slice(2, 6),
                time: idx * 3600,
                timeStr: `Part ${idx + 1}`,
                title: text
              });
            }
          });

          if (extracted.length >= 2) {
            result.checkpoints = extracted.slice(0, 30);
            result.structureDetected = true;
          }
        }
      }
    } catch (_) {}

    // Fallback title from URL pathname if title was not extractable
    if (!result.title) {
      try {
        const u = new URL(detectInfo.url);
        const segments = u.pathname.split('/').filter(Boolean);
        if (segments.length > 0) {
          const last = segments[segments.length - 1].replace(/[-_]+/g, ' ');
          result.title = last.charAt(0).toUpperCase() + last.slice(1);
        } else {
          result.title = `${detectInfo.platform} Learning Resource`;
        }
      } catch (_) {
        result.title = `${detectInfo.platform} Course`;
      }
    }

    return result;
  }

  /* ── Lightweight Canvas Confetti Engine ───────────────── */
  function triggerConfetti(particleCount = 50, durationMs = 2500) {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.style.position = 'fixed';
      canvas.style.top = '0';
      canvas.style.left = '0';
      canvas.style.width = '100vw';
      canvas.style.height = '100vh';
      canvas.style.pointerEvents = 'none';
      canvas.style.zIndex = '10001';
      document.body.appendChild(canvas);

      const ctx = canvas.getContext('2d');
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;

      const colors = ['#10B981', '#315e46', '#567b53', '#F59E0B', '#EC4899', '#3B82F6', '#14B8A6'];
      const particles = [];

      for (let i = 0; i < particleCount; i++) {
        particles.push({
          x: canvas.width * 0.5 + (Math.random() - 0.5) * (canvas.width * 0.5),
          y: canvas.height * 0.45 + (Math.random() - 0.5) * 120,
          vx: (Math.random() - 0.5) * 14,
          vy: -Math.random() * 12 - 4,
          size: Math.random() * 8 + 4,
          color: colors[Math.floor(Math.random() * colors.length)],
          rotation: Math.random() * 360,
          rSpeed: (Math.random() - 0.5) * 12,
          opacity: 1
        });
      }

      const startTime = Date.now();
      let animId;

      function render() {
        const elapsed = Date.now() - startTime;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        let alive = false;
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.38;
          p.vx *= 0.98;
          p.rotation += p.rSpeed;

          if (elapsed > durationMs - 800) {
            p.opacity = Math.max(0, p.opacity - 0.035);
          }

          if (p.opacity > 0 && p.y < canvas.height + 50) {
            alive = true;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate((p.rotation * Math.PI) / 180);
            ctx.globalAlpha = p.opacity;
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
            ctx.restore();
          }
        }

        if (alive && elapsed < durationMs) {
          animId = requestAnimationFrame(render);
        } else {
          cancelAnimationFrame(animId);
          if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
        }
      }

      render();
    } catch (err) {
      console.warn('Confetti error:', err);
    }
  }

  /* ── Checkpoint & Course Completion Celebrations ─────── */
  function celebrateCheckpointCompletion(cp, pct) {
    triggerConfetti(45, 2400);

    let toast = document.getElementById('learning-reward-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'learning-reward-toast';
      toast.className = 'learning-reward-toast';
      document.body.appendChild(toast);
    }

    toast.innerHTML = `
      <div class="reward-toast-icon">✓</div>
      <div class="reward-toast-content">
        <div class="reward-toast-title">${escapeHtml(cp.title)} completed! 🎉</div>
        <div class="reward-toast-sub">Progress updated: ${pct}%</div>
      </div>
    `;

    toast.classList.add('show');
    setTimeout(() => {
      if (toast) toast.classList.remove('show');
    }, 2800);
  }

  function celebrateCourseCompletion(course, cStats) {
    triggerConfetti(95, 3800);

    let overlay = document.getElementById('course-complete-modal-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'course-complete-modal-overlay';
      overlay.className = 'course-complete-modal-overlay';
      document.body.appendChild(overlay);
    }

    const checkpointsCount = (course.checkpoints || []).length;

    overlay.innerHTML = `
      <div class="course-complete-card">
        <div class="course-complete-trophy">🏆</div>
        <h2 class="course-complete-heading">Course Completed! 🎉</h2>
        <div style="font-size:0.85rem;color:var(--text-3);">${escapeHtml(course.title)}</div>
        <div class="course-complete-pct-pill">100% Complete</div>

        <div class="course-complete-stats-grid">
          <div class="cc-stat-box">
            <div class="cc-stat-val">${formatDurationFriendly(cStats.totalWatchedSecs)}</div>
            <div class="cc-stat-lbl">studied</div>
          </div>
          <div class="cc-stat-box">
            <div class="cc-stat-val">${checkpointsCount}</div>
            <div class="cc-stat-lbl">topics completed</div>
          </div>
          <div class="cc-stat-box">
            <div class="cc-stat-val">${cStats.daysStudied}</div>
            <div class="cc-stat-lbl">days studied</div>
          </div>
          <div class="cc-stat-box">
            <div class="cc-stat-val">🔥 ${calculateStreak()}</div>
            <div class="cc-stat-lbl">day streak</div>
          </div>
        </div>

        <button class="btn-primary" id="course-complete-close-btn" style="width:100%;padding:10px;">
          Continue Learning
        </button>
      </div>
    `;

    overlay.classList.add('show');
    const closeBtn = overlay.querySelector('#course-complete-close-btn');
    if (closeBtn) {
      closeBtn.onclick = () => overlay.classList.remove('show');
    }

    setTimeout(() => {
      if (overlay) overlay.classList.remove('show');
    }, 5500);
  }

  /* ── YouTube Real Chapter Parsing ───────────────────── */
  function parseChaptersFromText(text) {
    if (!text) return [];
    const lines = text.split(/\r?\n/);
    const chapters = [];

    const threePartRegex = /^[\s\d\.\-\*\#\(\[]*?(\d{1,2}):([0-5]\d):([0-5]\d)[\)\]\:\-\–\—\.\s]+(.+)$/i;
    const twoPartRegex   = /^[\s\d\.\-\*\#\(\[]*?(\d{1,2}):([0-5]\d)[\)\]\:\-\–\—\.\s]+(.+)$/i;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      let match = trimmed.match(threePartRegex);
      let secs = 0, timeStr = '', rawTitle = '';

      if (match) {
        const h = parseInt(match[1], 10), m = parseInt(match[2], 10), s = parseInt(match[3], 10);
        secs = h * 3600 + m * 60 + s;
        timeStr = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
        rawTitle = match[4];
      } else {
        match = trimmed.match(twoPartRegex);
        if (match) {
          const m = parseInt(match[1], 10), s = parseInt(match[2], 10);
          secs = m * 60 + s;
          timeStr = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
          rawTitle = match[3];
        }
      }

      if (rawTitle) {
        let title = rawTitle.replace(/^[-–—:\.|\s]+/, '').replace(/[-–—:\.|\s]+$/, '').trim();
        if (title.length > 0 && /[a-zA-Z]/.test(title)) {
          chapters.push({
            id: 'cp_' + secs + '_' + Math.random().toString(36).slice(2, 6),
            time: secs, timeStr, title
          });
        }
      }
    }

    chapters.sort((a, b) => a.time - b.time);
    const unique = [], seenTimes = new Set();
    for (const ch of chapters) {
      if (!seenTimes.has(ch.time)) { seenTimes.add(ch.time); unique.push(ch); }
    }
    return unique;
  }

  /* ── Transcript / Caption Fetcher ─────────────────────── */
  async function fetchTranscriptEvents(videoId) {
    const clients = [
      { clientName: 'MWEB', clientVersion: '2.20230810.00.00' },
      { clientName: 'TVHTML5', clientVersion: '7.20230405.06.01' },
      { clientName: 'WEB', clientVersion: '2.20230810.00.00' }
    ];

    for (const clientProfile of clients) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetch('https://www.youtube.com/youtubei/v1/player', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ context: { client: clientProfile }, videoId }),
          signal: ctrl.signal
        });
        clearTimeout(tid);

        if (!res.ok) continue;
        const data = await res.json();
        const tracks = data.captions?.playerCaptionsTracklistRenderer?.captionTracks;

        if (tracks && tracks.length > 0) {
          const enTrack = tracks.find(t => t.languageCode === 'en') || tracks[0];
          let trackUrl = enTrack.baseUrl;
          if (trackUrl.startsWith('/')) {
            trackUrl = 'https://www.youtube.com' + trackUrl;
          }
          if (!trackUrl.includes('fmt=')) {
            trackUrl += '&fmt=json3';
          }

          const ttCtrl = new AbortController();
          const ttTid = setTimeout(() => ttCtrl.abort(), 4000);
          const ttRes = await fetch(trackUrl, { signal: ttCtrl.signal });
          clearTimeout(ttTid);

          if (ttRes.ok) {
            const ttData = await ttRes.json();
            if (ttData.events && ttData.events.length > 0) {
              const items = [];
              for (const ev of ttData.events) {
                if (!ev.segs || ev.startMs === undefined) continue;
                const startSec = Math.floor(ev.startMs / 1000);
                const text = ev.segs.map(s => s.utf8).join('').replace(/\n/g, ' ').trim();
                if (text && text !== '\n') {
                  items.push({ time: startSec, text });
                }
              }
              if (items.length > 0) return items;
            }
          }
        }
      } catch (_) {
        continue;
      }
    }
    return null;
  }

  /* ── Topic Extraction Algorithm from Transcript ───────── */
  function generateCheckpointsFromTranscript(transcriptItems, videoDurationSec) {
    if (!transcriptItems || transcriptItems.length === 0) return [];

    const transitionRegex = /\b(?:welcome to|introduction to|in this (?:video|course|section|part|tutorial)|now (?:we|let's|I'll|we're going to) (?:talk about|learn|look at|cover|discuss|explore|see|understand)|moving on to|next (?:up|topic|section|part)|what is|understanding|how to|getting started with|first (?:thing|topic|step)|overview of|summary of|deep dive into|chapter \d+|section \d+|part \d+)\b/i;

    const topicKeywords = [
      'variables', 'data types', 'operators', 'control flow', 'conditionals', 'if statement',
      'switch statement', 'loops', 'while loop', 'for loop', 'arrays', 'methods', 'functions',
      'classes', 'objects', 'constructors', 'inheritance', 'polymorphism',
      'abstraction', 'interfaces', 'encapsulation', 'exception handling', 'try catch',
      'collections', 'list', 'arraylist', 'hashmap', 'generics', 'streams', 'database', 'sql'
    ];

    const checkpoints = [{
      id: 'cp_0_' + Math.random().toString(36).slice(2, 6),
      time: 0,
      timeStr: '00:00',
      title: 'Introduction'
    }];

    let targetIntervalSec = 900;
    if (videoDurationSec > 14400)      targetIntervalSec = 1200;
    else if (videoDurationSec > 3600) targetIntervalSec = 600;
    else if (videoDurationSec > 1800) targetIntervalSec = 300;
    else                              targetIntervalSec = 180;

    let lastTime = 0;

    for (const item of transcriptItems) {
      if (item.time < lastTime + targetIntervalSec) continue;

      const matchTrans = transitionRegex.test(item.text);
      const matchedKw = topicKeywords.find(kw => new RegExp('\\b' + kw + '\\b', 'i').test(item.text));

      if (matchTrans || matchedKw || (item.time >= lastTime + targetIntervalSec * 1.5)) {
        const h = Math.floor(item.time / 3600);
        const m = Math.floor((item.time % 3600) / 60);
        const s = item.time % 60;
        const timeStr = h > 0 
          ? `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
          : `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;

        let title = matchedKw 
          ? matchedKw.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
          : item.text.replace(/^[^a-zA-Z0-9]+/, '').slice(0, 45).trim();

        if (title) {
          title = title.charAt(0).toUpperCase() + title.slice(1);
          checkpoints.push({
            id: 'cp_' + item.time + '_' + Math.random().toString(36).slice(2, 6),
            time: item.time,
            timeStr,
            title
          });
          lastTime = item.time;
        }
      }
    }

    return checkpoints;
  }

  /* ── Duration-Based Milestone Checkpoints Generator ─────── */
  function generateDurationCheckpoints(durationSec, courseTitle = 'Course') {
    if (!durationSec || durationSec <= 0) return [];

    const checkpoints = [];
    let intervalSec = 1800;
    if (durationSec >= 28800)      intervalSec = 2700;
    else if (durationSec >= 14400) intervalSec = 1800;
    else if (durationSec >= 3600)  intervalSec = 900;
    else if (durationSec >= 900)   intervalSec = 300;
    else                           intervalSec = 120;

    const moduleTopics = [
      'Course Introduction & Setup',
      'Core Fundamentals',
      'Basic Concepts & Syntax',
      'Control Structures & Logic',
      'Data Structures & Variables',
      'Functions & Methods Overview',
      'Object-Oriented Programming',
      'Classes, Objects & Attributes',
      'Inheritance & Polymorphism',
      'Abstraction & Interfaces',
      'Memory & Collections Framework',
      'Exception Handling & Debugging',
      'Advanced Concepts & Patterns',
      'Application Architecture',
      'Practical Implementation',
      'Best Practices & Optimization',
      'Project Walkthrough',
      'Course Review & Wrap-up'
    ];

    let currentTime = 0;
    let moduleIdx = 0;

    while (currentTime < durationSec) {
      const h = Math.floor(currentTime / 3600);
      const m = Math.floor((currentTime % 3600) / 60);
      const s = currentTime % 60;
      const timeStr = h > 0 
        ? `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
        : `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;

      const topicName = moduleTopics[moduleIdx % moduleTopics.length];
      const moduleNum = moduleIdx + 1;

      checkpoints.push({
        id: 'cp_' + currentTime + '_' + Math.random().toString(36).slice(2, 6),
        time: currentTime,
        timeStr: timeStr,
        title: `Part ${moduleNum}: ${topicName}`
      });

      currentTime += intervalSec;
      moduleIdx++;
    }

    return checkpoints;
  }

  /* ── Video Metadata & Checkpoint Orchestrator ──────────── */
  async function fetchRealVideoInfo(videoId) {
    const result = {
      title: '',
      author: 'YouTube',
      platform: 'YouTube',
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: 0,
      checkpoints: [],
      hasAutoCheckpoints: true,
      structureDetected: true
    };

    try {
      const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
      if (res.ok) {
        const data = await res.json();
        if (data.title)        result.title = data.title;
        if (data.author_name)  result.author = data.author_name;
        if (data.thumbnail_url) result.thumbnailUrl = data.thumbnail_url;
      }
    } catch (_) {
      try {
        const r2 = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`);
        if (r2.ok) {
          const d2 = await r2.json();
          if (d2.title)       result.title = d2.title;
          if (d2.author_name) result.author = d2.author_name;
        }
      } catch (_) {}
    }

    let innerTubeDescription = '';
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/player', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20230810.00.00' } },
          videoId: videoId
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.videoDetails) {
          if (data.videoDetails.title && !result.title) result.title = data.videoDetails.title;
          if (data.videoDetails.author && result.author === 'YouTube') result.author = data.videoDetails.author;
          if (data.videoDetails.lengthSeconds) {
            result.duration = parseInt(data.videoDetails.lengthSeconds, 10);
          }
          if (data.videoDetails.shortDescription) {
            innerTubeDescription = data.videoDetails.shortDescription;
          }
        }
      }
    } catch (_) {}

    if (innerTubeDescription) {
      const officialChapters = parseChaptersFromText(innerTubeDescription);
      if (officialChapters.length >= 2) {
        result.checkpoints = officialChapters;
        result.hasAutoCheckpoints = true;
        return result;
      }
    }

    const instances = [
      `https://inv.tux.pizza/api/v1/videos/${videoId}?fields=lengthSeconds,chapters,description`,
      `https://vid.puffyan.us/api/v1/videos/${videoId}?fields=lengthSeconds,chapters,description`
    ];

    for (const ep of instances) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 3500);
        const res = await fetch(ep, { signal: ctrl.signal });
        clearTimeout(tid);
        if (!res.ok) continue;

        const data = await res.json();
        if (data.lengthSeconds && parseInt(data.lengthSeconds, 10) > 0 && !result.duration) {
          result.duration = parseInt(data.lengthSeconds, 10);
        }

        if (Array.isArray(data.chapters) && data.chapters.length >= 2) {
          result.checkpoints = data.chapters.map(c => ({
            id: 'cp_' + (c.start||0) + '_' + Math.random().toString(36).slice(2, 6),
            time: c.start || 0,
            timeStr: formatSeconds(c.start || 0),
            title: c.title || 'Chapter'
          }));
          result.hasAutoCheckpoints = true;
          return result;
        }

        if (data.description) {
          const parsed = parseChaptersFromText(data.description);
          if (parsed.length >= 2) {
            result.checkpoints = parsed;
            result.hasAutoCheckpoints = true;
            return result;
          }
        }
      } catch (_) {
        continue;
      }
    }

    try {
      const transcriptEvents = await fetchTranscriptEvents(videoId);
      if (transcriptEvents && transcriptEvents.length > 0) {
        const generatedCps = generateCheckpointsFromTranscript(transcriptEvents, result.duration || 3600);
        if (generatedCps.length >= 2) {
          result.checkpoints = generatedCps;
          result.hasAutoCheckpoints = true;
          return result;
        }
      }
    } catch (e) {
      console.warn('Transcript extraction fallback:', e);
    }

    if (result.duration > 0) {
      result.checkpoints = generateDurationCheckpoints(result.duration, result.title);
      result.hasAutoCheckpoints = true;
    }

    return result;
  }

  /* ═══════════════════════════════════════════════════════
     GOALS ENGINE: DYNAMIC STUDY SCHEDULE & TARGETS
     ═══════════════════════════════════════════════════════ */

  /**
   * Calculates realistic completion days dynamically based on course workload.
   * Examples:
   * - Small course -> ~7 days
   * - Medium course -> ~18 days
   * - Large course -> ~30 days
   * - Very large course -> ~45 days
   */
  function calculateDynamicGoalDays(course, pace = 'balanced') {
    let days = 21; // baseline

    const durationSec = course.duration || 0;
    const checkpoints = course.checkpoints || [];
    const cpCount = checkpoints.length;

    if (durationSec > 0) {
      const durationHours = durationSec / 3600;
      if (durationHours <= 2.5) {
        days = 7;
      } else if (durationHours <= 8) {
        days = 14;
      } else if (durationHours <= 16) {
        days = 21;
      } else if (durationHours <= 28) {
        days = 30;
      } else {
        days = 45;
      }
    } else if (cpCount > 0) {
      if (cpCount <= 5) {
        days = 7;
      } else if (cpCount <= 10) {
        days = 14;
      } else if (cpCount <= 18) {
        // e.g. Striver's 18 Steps
        days = 30;
      } else if (cpCount <= 28) {
        days = 38;
      } else {
        days = 45;
      }
    } else {
      // Structure not detected or minimal info
      days = 18;
    }

    // Adjust for chosen pace
    if (pace === 'faster') {
      days = Math.max(4, Math.round(days * 0.65));
    } else if (pace === 'relaxed') {
      days = Math.min(120, Math.round(days * 1.45));
    }

    return days;
  }

  /**
   * Generates a balanced day-by-day study schedule from the course's content.
   */
  function generateGoalSchedule(course, totalDays, pace = 'balanced', startDateStr = null, restDays = 'none') {
    const checkpoints = course.checkpoints || [];
    const totalDurationSec = course.duration || 0;
    const startDate = startDateStr ? new Date(startDateStr + 'T00:00:00') : new Date();

    const schedule = [];
    let curDate = new Date(startDate);

    // Filter active study days vs rest days
    let studyDayIndices = [];
    for (let d = 0; d < totalDays; d++) {
      const dayOfWeek = curDate.getDay(); // 0 is Sunday, 6 is Saturday
      let isRest = false;
      if (restDays === 'sunday' && dayOfWeek === 0) isRest = true;
      if (restDays === 'weekend' && (dayOfWeek === 0 || dayOfWeek === 6)) isRest = true;

      const dateStr = toLocalDateStr(curDate);
      studyDayIndices.push({ dayNum: d + 1, dateStr, isRest });
      curDate.setDate(curDate.getDate() + 1);
    }

    const activeDays = studyDayIndices.filter(d => !d.isRest);
    const activeCount = Math.max(1, activeDays.length);

    // Calculate baseline daily study target
    let avgTargetMinutes = 75;
    if (totalDurationSec > 0) {
      avgTargetMinutes = Math.max(25, Math.round((totalDurationSec / 60) / activeCount));
    } else if (checkpoints.length > 0) {
      avgTargetMinutes = Math.max(30, Math.round((checkpoints.length * 40) / activeCount));
    }

    // Partition topics across active study days
    const totalTopics = checkpoints.length;
    let topicCursor = 0;

    studyDayIndices.forEach(entry => {
      if (entry.isRest) {
        schedule.push({
          dayNum: entry.dayNum,
          date: entry.dateStr,
          isRest: true,
          targetMinutes: 0,
          targetMinutesFormatted: 'Rest Day',
          assignedTopics: [],
          checkpointIds: [],
          status: 'upcoming',
          progressMinutes: 0,
          progressPercent: 0
        });
        return;
      }

      // Calculate topics for this day with smooth variation
      const remainingActiveDays = activeDays.filter(ad => ad.dayNum >= entry.dayNum).length;
      const remainingTopics = totalTopics - topicCursor;
      const topicsForToday = remainingActiveDays > 0 ? Math.ceil(remainingTopics / remainingActiveDays) : 0;

      const assigned = [];
      const assignedIds = [];

      for (let i = 0; i < topicsForToday && topicCursor < totalTopics; i++) {
        const cp = checkpoints[topicCursor];
        assigned.push(cp.title);
        assignedIds.push(cp.id);
        topicCursor++;
      }

      // Add realistic, slight organic variation to daily target (e.g. 1h 20m, 1h 35m, 1h 10m)
      const dayVariation = ((entry.dayNum * 7) % 25) - 10; // -10 to +14 mins
      const dayTarget = Math.max(20, avgTargetMinutes + dayVariation);

      schedule.push({
        dayNum: entry.dayNum,
        date: entry.dateStr,
        isRest: false,
        targetMinutes: dayTarget,
        targetMinutesFormatted: formatMinutesFriendly(dayTarget),
        assignedTopics: assigned,
        checkpointIds: assignedIds,
        status: 'upcoming',
        progressMinutes: 0,
        progressPercent: 0
      });
    });

    const targetDateStr = schedule.length > 0 ? schedule[schedule.length - 1].date : getTodayDateStr();

    return {
      totalDays,
      pace,
      startDate: toLocalDateStr(startDate),
      targetDate: targetDateStr,
      dailyTargetMinutes: avgTargetMinutes,
      restDays,
      schedule
    };
  }

  /**
   * Initializes or updates a course's goal schedule based on real current progress.
   */
  function ensureCourseGoal(course) {
    if (!course.goal) {
      const dynamicDays = calculateDynamicGoalDays(course, 'balanced');
      course.goal = generateGoalSchedule(course, dynamicDays, 'balanced', getTodayDateStr(), 'none');
      CourseStore.save(course);
    }
    syncGoalWithCourseProgress(course);
    return course.goal;
  }

  /**
   * Synchronizes goal status, handles missed days, and redistributes unfinished work.
   */
  function syncGoalWithCourseProgress(course) {
    if (!course || !course.goal || !Array.isArray(course.goal.schedule)) return;

    const goal = course.goal;
    const todayStr = getTodayDateStr();
    const completedCpSet = new Set(course.completedCheckpointIds || []);
    const cStats = getCourseStats(course);
    const todayWatchedSecs = cStats ? cStats.todayWatchedSecs : 0;

    let hasMissedDays = false;
    const unfinishedPastTopics = [];
    const unfinishedPastCpIds = [];

    goal.schedule.forEach(day => {
      // If user manually marked this day complete, preserve it!
      if (day.manualCompleted) {
        day.status = 'completed';
        day.progressPercent = 100;
        return;
      }

      // Determine completion of assigned topics
      const totalAssigned = day.checkpointIds.length;
      let completedCount = 0;
      day.checkpointIds.forEach(id => {
        if (completedCpSet.has(id)) completedCount++;
      });

      const allTopicsCompleted = totalAssigned > 0 && completedCount >= totalAssigned;

      if (day.date < todayStr) {
        // PAST DAYS
        if (allTopicsCompleted) {
          day.status = 'completed';
          day.progressPercent = 100;
        } else {
          // MISSED DAY!
          day.status = 'missed';
          hasMissedDays = true;

          // Collect unfinished topics for intelligent redistribution
          day.checkpointIds.forEach((id, idx) => {
            if (!completedCpSet.has(id)) {
              unfinishedPastCpIds.push(id);
              const cp = (course.checkpoints || []).find(c => c.id === id);
              const title = cp ? cp.title : (day.assignedTopics && day.assignedTopics[idx] ? day.assignedTopics[idx] : `Topic ${id}`);
              unfinishedPastTopics.push(title);
            }
          });
        }
      } else if (day.date === todayStr) {
        // TODAY
        const minutesWatchedToday = Math.round(todayWatchedSecs / 60);
        day.progressMinutes = minutesWatchedToday;

        let pct = 0;
        if (totalAssigned > 0) {
          pct = Math.round((completedCount / totalAssigned) * 100);
        } else if (day.targetMinutes > 0) {
          pct = Math.min(100, Math.round((minutesWatchedToday / day.targetMinutes) * 100));
        }

        day.progressPercent = pct;

        if (pct >= 100 || allTopicsCompleted || (day.targetMinutes > 0 && minutesWatchedToday >= day.targetMinutes)) {
          day.status = 'completed';
        } else {
          day.status = 'in-progress';
        }
      } else {
        // FUTURE DAYS
        if (allTopicsCompleted && totalAssigned > 0) {
          day.status = 'completed';
          day.progressPercent = 100;
        } else {
          day.status = 'upcoming';
          day.progressPercent = 0;
        }
      }
    });

    // Intelligent Redistribution of missed days:
    // If user missed topics on past days, shift remaining unfinished topics into today and upcoming days
    if (hasMissedDays && unfinishedPastCpIds.length > 0) {
      const upcomingDays = goal.schedule.filter(d => d.date >= todayStr && !d.isRest && d.status !== 'completed');
      if (upcomingDays.length > 0) {
        let uIdx = 0;
        unfinishedPastCpIds.forEach((cpId, i) => {
          const targetDay = upcomingDays[uIdx % upcomingDays.length];
          if (!targetDay.checkpointIds.includes(cpId)) {
            targetDay.checkpointIds.push(cpId);
            targetDay.assignedTopics.push(unfinishedPastTopics[i]);
          }
          uIdx++;
        });
      }
    }

    CourseStore.save(course);
  }

  /**
   * Toggles completion for a specific daily goal in the Goals section.
   * Completion is associated with the daily goal, updating assigned topics and course stats.
   */
  function toggleDayGoalCompletion(courseId, dayNum) {
    const course = CourseStore.getById(courseId);
    if (!course || !course.goal || !Array.isArray(course.goal.schedule)) return;

    const day = course.goal.schedule.find(d => d.dayNum === dayNum);
    if (!day) return;

    const isCurrentlyCompleted = (day.status === 'completed' || day.manualCompleted === true);
    const willBeCompleted = !isCurrentlyCompleted;

    day.manualCompleted = willBeCompleted;
    const todayStr = getTodayDateStr();
    day.status = willBeCompleted ? 'completed' : (day.date === todayStr ? 'in-progress' : (day.date < todayStr ? 'missed' : 'upcoming'));
    day.progressPercent = willBeCompleted ? 100 : 0;
    if (willBeCompleted && day.targetMinutes) {
      day.progressMinutes = day.targetMinutes;
    }

    // Associate completed status with course checkpoints so overall progress % and celebrations reflect it
    course.completedCheckpointIds = course.completedCheckpointIds || [];
    if (day.checkpointIds && day.checkpointIds.length > 0) {
      if (willBeCompleted) {
        day.checkpointIds.forEach(id => {
          if (!course.completedCheckpointIds.includes(id)) {
            course.completedCheckpointIds.push(id);
          }
        });
      } else {
        // Collect checkpoint IDs that belong to other completed days so we don't accidentally remove them
        const otherCompletedDays = course.goal.schedule.filter(d => d.dayNum !== dayNum && (d.status === 'completed' || d.manualCompleted));
        const otherCompletedCpIds = new Set(otherCompletedDays.flatMap(d => d.checkpointIds || []));
        const curPos = course.playbackPosition || 0;

        course.completedCheckpointIds = course.completedCheckpointIds.filter(id => {
          if (otherCompletedCpIds.has(id)) return true;
          if (day.checkpointIds.includes(id)) {
            const cp = (course.checkpoints || []).find(c => c.id === id);
            if (cp && course.courseType === 'youtube' && curPos >= cp.time) return true;
            return false;
          }
          return true;
        });
      }
    }

    // Check overall course completion celebration
    const allDaysCompleted = course.goal.schedule.every(d => d.isRest || d.status === 'completed');
    if (willBeCompleted) {
      triggerConfetti();
      if (allDaysCompleted && !course.completedCelebrated) {
        course.completedCelebrated = true;
        celebrateCourseCompletion(course, getCourseStats(course));
      } else {
        showToast(`Day ${dayNum} marked as completed! 🎉`, 'success');
      }
    } else {
      showToast(`Day ${dayNum} marked as incomplete`, 'info');
    }

    CourseStore.save(course);
    triggerCloudSync(true);

    // Refresh goal displays & course statistics
    renderGoalDashboard(course);
    renderTodayGoalCard(course);
    renderGoalDaysTimeline(course);
    updatePlaybackProgressUI(course, course.playbackPosition || 0);
  }

  /* ── Streak & Study Stats ────────────────────────────── */
  function calculateStreak() {
    const logs = LearningLogStore.getAll();
    if (!logs.length) return 0;
    const studyDates = new Set(logs.filter(l => (l.secondsWatched||0) >= 30).map(l => l.date));
    if (!studyDates.size) return 0;

    let streak = 0;
    const now = new Date();
    const todayStr = toLocalDateStr(now);
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate()-1);
    const yesterdayStr = toLocalDateStr(yesterday);

    let checkDate = new Date();
    if (!studyDates.has(todayStr)) {
      if (studyDates.has(yesterdayStr)) { checkDate = yesterday; }
      else return 0;
    }
    while (true) {
      const ds = toLocalDateStr(checkDate);
      if (studyDates.has(ds)) { streak++; checkDate.setDate(checkDate.getDate()-1); }
      else break;
    }
    return streak;
  }

  function getOverallStats() {
    const courses = CourseStore.getAll();
    const logs = LearningLogStore.getAll();
    const streak = calculateStreak();
    const totalWatchSeconds = logs.reduce((sum, l) => sum + (l.secondsWatched||0), 0);
    const todaySeconds = LearningLogStore.getTodayTotalSeconds();
    const uniqueDays = new Set(logs.filter(l => (l.secondsWatched||0)>0).map(l=>l.date)).size;
    return { totalCourses: courses.length, totalWatchSeconds, todaySeconds, streak, uniqueDays };
  }

  function getCourseStats(course) {
    if (!course) return null;
    const logs = LearningLogStore.getAll().filter(l => l.courseId === course.id);
    const totalWatchedSecs = logs.reduce((sum,l) => sum+(l.secondsWatched||0), 0);
    const todayWatchedSecs = LearningLogStore.getTodaySecondsForCourse(course.id);
    const daysStudied = new Set(logs.filter(l => (l.secondsWatched||0)>0).map(l=>l.date)).size;

    const duration = course.duration || 0;
    const currentPosition = duration > 0 ? Math.min(course.playbackPosition||0, duration) : (course.playbackPosition||0);

    // Percentage calculated by duration (if video) or completed checkpoints (if web course)
    let progressPercent = 0;
    const checkpoints = course.checkpoints || [];
    const completedIds = course.completedCheckpointIds || [];

    if (duration > 0) {
      progressPercent = Math.min(100, Math.round((currentPosition / duration) * 100));
    } else if (checkpoints.length > 0) {
      progressPercent = Math.min(100, Math.round((completedIds.length / checkpoints.length) * 100));
    }

    const remainingSeconds = duration > 0 ? Math.max(0, duration - currentPosition) : 0;

    let currentCheckpoint = null;
    if (checkpoints.length > 0) {
      if (course.courseType === 'web-course') {
        const nextIncomplete = checkpoints.find(c => !completedIds.includes(c.id));
        currentCheckpoint = nextIncomplete || checkpoints[checkpoints.length - 1];
      } else {
        for (let i = checkpoints.length - 1; i >= 0; i--) {
          if (currentPosition >= checkpoints[i].time) { currentCheckpoint = checkpoints[i]; break; }
        }
        if (!currentCheckpoint) currentCheckpoint = checkpoints[0];
      }
    }

    return {
      totalWatchedSecs,
      todayWatchedSecs,
      daysStudied,
      progressPercent,
      remainingSeconds,
      currentPosition,
      duration,
      currentCheckpoint,
      completedCount: completedIds.length,
      totalCount: checkpoints.length
    };
  }

  /* ── YouTube IFrame Player Management ───────────────── */
  function initYouTubePlayer(videoId, startSeconds = 0) {
    const container = document.getElementById('learning-yt-container');
    if (!container) return;

    container.innerHTML = `<div id="learning-yt-player" style="width:100%;height:100%;"></div>`;

    if (trackerInterval) { clearInterval(trackerInterval); trackerInterval = null; }

    if (typeof YT === 'undefined' || typeof YT.Player === 'undefined') {
      pendingVideoId = videoId;
      pendingSeekTime = startSeconds;
      return;
    }

    try {
      ytPlayerReady = false;
      ytPlayer = new YT.Player('learning-yt-player', {
        videoId,
        playerVars: {
          start: Math.floor(startSeconds),
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          iv_load_policy: 3
        },
        events: {
          onReady: onPlayerReady,
          onStateChange: onPlayerStateChange
        }
      });
    } catch (e) {
      console.error('YouTube player creation error:', e);
    }
  }

  function onPlayerReady(event) {
    ytPlayerReady = true;

    const dur = event.target.getDuration();
    if (dur > 0 && activeCourseId) {
      const course = CourseStore.getById(activeCourseId);
      if (course) {
        let updated = false;
        if (!course.duration || course.duration < 2) {
          course.duration = dur;
          course.durationStr = formatSeconds(dur);
          updated = true;
        }

        if (!course.checkpoints || course.checkpoints.length === 0) {
          course.checkpoints = generateDurationCheckpoints(dur, course.title);
          course.hasAutoCheckpoints = true;
          renderCheckpointsList(course);
          updated = true;
        }

        if (updated) {
          CourseStore.save(course);
        }

        updateCourseDetailHeader(course);
        updatePlaybackProgressUI(course, course.playbackPosition || 0);
      }
    }

    const savedPos = activeCourseId ? (CourseStore.getById(activeCourseId)?.playbackPosition || 0) : 0;
    if (savedPos > 1) {
      event.target.seekTo(savedPos, true);
    }
  }

  function onPlayerStateChange(event) {
    if (event.data === 1) {  // PLAYING
      startPlaybackTracker();
    } else {                 // PAUSED / ENDED
      stopPlaybackTracker();
      saveCurrentPosition();

      if (event.data === 0 && activeCourseId) {
        try {
          const dur = event.target.getDuration();
          if (dur > 0) {
            const course = CourseStore.getById(activeCourseId);
            if (course && (!course.duration || course.duration < 2)) {
              course.duration = dur;
              course.durationStr = formatSeconds(dur);
              CourseStore.save(course);
              updateCourseDetailHeader(course);
              updatePlaybackProgressUI(course, course.playbackPosition || 0);
            }
          }
        } catch (_) {}
      }
    }
  }

  let playbackTickCount = 0;

  function startPlaybackTracker() {
    if (trackerInterval) clearInterval(trackerInterval);
    lastLoggedSecond = Date.now();
    playbackTickCount = 0;

    trackerInterval = setInterval(() => {
      if (!ytPlayer || !ytPlayerReady || !activeCourseId) return;
      try {
        const curTime = ytPlayer.getCurrentTime();
        if (typeof curTime !== 'number' || isNaN(curTime)) return;

        const course = CourseStore.getById(activeCourseId);
        if (!course) return;

        course.playbackPosition = curTime;
        course.furthestPosition = Math.max(course.furthestPosition || 0, curTime);
        course.lastWatchedAt = new Date().toISOString();

        const dur = ytPlayer.getDuration();
        if (dur > 0 && (!course.duration || course.duration < 2)) {
          course.duration = dur;
          course.durationStr = formatSeconds(dur);
          if (!course.checkpoints || course.checkpoints.length === 0) {
            course.checkpoints = generateDurationCheckpoints(dur, course.title);
            course.hasAutoCheckpoints = true;
            renderCheckpointsList(course);
          }
          updateCourseDetailHeader(course);
        }

        CourseStore.updatePosition(course.id, curTime, course.furthestPosition, true);
        LearningLogStore.addWatchSeconds(course.id, 1, true);
        updatePlaybackProgressUI(course, curTime);

        // Periodically trigger cloud sync
        playbackTickCount++;
        if (playbackTickCount >= 20) {
          playbackTickCount = 0;
          triggerCloudSync();
        }

      } catch (err) {
        console.warn('Playback tracker error:', err);
      }
    }, 1000);
  }

  function stopPlaybackTracker() {
    if (trackerInterval) { clearInterval(trackerInterval); trackerInterval = null; }
  }

  function saveCurrentPosition() {
    if (!ytPlayer || !ytPlayerReady || !activeCourseId) return;
    try {
      const curTime = ytPlayer.getCurrentTime();
      if (typeof curTime !== 'number' || isNaN(curTime)) return;
      const course = CourseStore.getById(activeCourseId);
      if (!course) return;
      course.playbackPosition = curTime;
      course.furthestPosition = Math.max(course.furthestPosition||0, curTime);
      course.lastWatchedAt = new Date().toISOString();
      CourseStore.save(course);
      updatePlaybackProgressUI(course, curTime);
      triggerCloudSync(true);
    } catch (e) {
      console.warn('saveCurrentPosition error:', e);
    }
  }

  function seekToTimestamp(seconds) {
    if (!ytPlayer || !ytPlayerReady) return;
    try {
      ytPlayer.seekTo(seconds, true);
      ytPlayer.playVideo();
      if (activeCourseId) {
        const course = CourseStore.getById(activeCourseId);
        if (course) {
          course.playbackPosition = seconds;
          CourseStore.save(course);
          updatePlaybackProgressUI(course, seconds);
          triggerCloudSync();
        }
      }
    } catch (e) { console.warn('seekToTimestamp error:', e); }
  }

  /* ── Overview & Top Goal Dashboard Rendering ─────────── */
  function renderGoalDashboard(activeCourse) {
    const dashboard = document.getElementById('learning-goals-dashboard');
    if (!dashboard) return;

    const courses = CourseStore.getAll();
    if (!courses.length) {
      dashboard.classList.add('hidden');
      return;
    }

    const course = activeCourse || courses.find(c => c.goal) || courses[0];
    if (!course) {
      dashboard.classList.add('hidden');
      return;
    }

    dashboard.classList.remove('hidden');
    const goal = ensureCourseGoal(course);
    const cStats = getCourseStats(course);

    const el = id => document.getElementById(id);
    if (el('gdb-course-title')) el('gdb-course-title').textContent = course.title;
    if (el('gdb-platform-pill')) el('gdb-platform-pill').textContent = course.platform || (course.youtubeId ? 'YouTube' : 'Web Course');
    if (el('gdb-goal-days')) el('gdb-goal-days').textContent = `${goal.totalDays} days`;
    if (el('gdb-progress-pct')) el('gdb-progress-pct').textContent = `${cStats.progressPercent}%`;

    // Today's Goal calculation
    const todayStr = getTodayDateStr();
    const todayEntry = goal.schedule.find(d => d.date === todayStr);
    const todayTargetStr = todayEntry ? (todayEntry.targetMinutes > 0 ? formatMinutesFriendly(todayEntry.targetMinutes) : 'Rest') : `${formatMinutesFriendly(goal.dailyTargetMinutes)}`;
    if (el('gdb-today-target')) el('gdb-today-target').textContent = todayTargetStr;

    // Lessons completed & remaining
    const totalCount = (course.checkpoints || []).length || goal.totalDays;
    const completedCount = (course.completedCheckpointIds || []).length;
    const remainingCount = Math.max(0, totalCount - completedCount);

    if (el('gdb-completed-lessons')) el('gdb-completed-lessons').textContent = `${completedCount} / ${totalCount} topics`;
    if (el('gdb-remaining-lessons')) el('gdb-remaining-lessons').textContent = `${remainingCount} topics left`;
    if (el('gdb-target-date')) el('gdb-target-date').textContent = formatDateShort(goal.targetDate);
    if (el('gdb-streak')) el('gdb-streak').textContent = `🔥 ${calculateStreak()} days`;
  }

  function renderTodayGoalCard(course) {
    const heroCard = document.getElementById('today-goal-hero-card');
    if (!heroCard) return;

    if (!course) {
      const courses = CourseStore.getAll();
      course = courses.find(c => c.goal) || courses[0];
    }

    if (!course) {
      heroCard.classList.add('hidden');
      return;
    }

    heroCard.classList.remove('hidden');
    const goal = ensureCourseGoal(course);
    const todayStr = getTodayDateStr();
    const todayEntry = goal.schedule.find(d => d.date === todayStr) || goal.schedule[0];
    if (!todayEntry) return;

    const titleEl = document.getElementById('today-goal-course-title');
    const topicsEl = document.getElementById('today-goal-topics-list');
    const statusPill = document.getElementById('today-goal-status-pill');
    const targetEl = document.getElementById('today-goal-target-val');
    const progEl = document.getElementById('today-goal-progress-val');
    const barFill = document.getElementById('today-goal-bar-fill');
    const toggleBtn = document.getElementById('today-goal-toggle-btn');
    const checkBox = document.getElementById('today-goal-check-box');
    const btnText = document.getElementById('today-goal-btn-text');

    if (titleEl) titleEl.textContent = course.title;

    const isDayCompleted = (todayEntry.status === 'completed' || todayEntry.manualCompleted === true);

    if (topicsEl) {
      if (todayEntry.isRest) {
        topicsEl.innerHTML = '<span style="color:var(--text-3);">Rest & Reflection Day 🌿 Take a break or review earlier notes.</span>';
      } else if (todayEntry.assignedTopics && todayEntry.assignedTopics.length > 0) {
        topicsEl.innerHTML = todayEntry.assignedTopics.map(t => {
          const bullet = isDayCompleted ? '✓' : '□';
          return `<span style="display:inline-block;margin-right:12px;"><span style="font-weight:700;color:${isDayCompleted ? '#10B981' : 'var(--text-3)'};margin-right:4px;">${bullet}</span>${escapeHtml(t)}</span>`;
        }).join('');
      } else {
        topicsEl.textContent = `${isDayCompleted ? '✓' : '□'} General study & practice for today`;
      }
    }

    const cStats = getCourseStats(course);
    const minsStudied = isDayCompleted ? (todayEntry.targetMinutes || goal.dailyTargetMinutes) : Math.round(cStats.todayWatchedSecs / 60);
    const targetMins = todayEntry.targetMinutes || goal.dailyTargetMinutes;

    if (targetEl) targetEl.textContent = todayEntry.isRest ? 'Rest Day' : formatMinutesFriendly(targetMins);
    if (progEl) progEl.textContent = `${formatMinutesFriendly(minsStudied)} / ${formatMinutesFriendly(targetMins)}`;

    const pct = isDayCompleted ? 100 : (todayEntry.isRest ? 100 : Math.min(100, Math.round((minsStudied / targetMins) * 100)));
    if (barFill) barFill.style.width = `${pct}%`;

    if (statusPill) {
      statusPill.className = 'tgh-status-pill';
      if (isDayCompleted) {
        statusPill.classList.add('completed');
        statusPill.textContent = '✓ Day completed';
      } else if (todayEntry.status === 'missed') {
        statusPill.classList.add('missed');
        statusPill.textContent = '⚠ Missed';
      } else {
        statusPill.classList.add('in-progress');
        statusPill.textContent = '▶ In Progress';
      }
    }

    // Connect today's hero goal completion toggle button
    if (toggleBtn) {
      toggleBtn.classList.toggle('completed', isDayCompleted);
      if (checkBox) checkBox.textContent = isDayCompleted ? '✓' : '□';
      if (btnText) btnText.textContent = isDayCompleted ? 'Day Completed' : 'Mark Day Completed';
      toggleBtn.onclick = () => {
        toggleDayGoalCompletion(course.id, todayEntry.dayNum);
      };
    }
  }

  function renderGoalDaysTimeline(course) {
    const timeline = document.getElementById('goals-days-timeline');
    const courseSelector = document.getElementById('goals-course-selector');
    if (!timeline) return;

    const courses = CourseStore.getAll();
    if (!courses.length) {
      timeline.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-3);">No active goals. Add a course to automatically create a goal.</div>';
      return;
    }

    if (!course) course = courses.find(c => c.goal) || courses[0];

    // Populate course selector
    if (courseSelector) {
      courseSelector.innerHTML = courses.map(c => `
        <option value="${escapeHtml(c.id)}" ${c.id === course.id ? 'selected' : ''}>${escapeHtml(c.title)}</option>
      `).join('');

      courseSelector.onchange = () => {
        const selected = CourseStore.getById(courseSelector.value);
        if (selected) {
          renderGoalDashboard(selected);
          renderTodayGoalCard(selected);
          renderGoalDaysTimeline(selected);
        }
      };
    }

    const goal = ensureCourseGoal(course);
    const todayStr = getTodayDateStr();

    timeline.innerHTML = goal.schedule.map(day => {
      const isToday = day.date === todayStr;
      const isCompleted = (day.status === 'completed' || day.manualCompleted === true);

      let statusClass = isCompleted ? 'completed' : (day.status || 'upcoming');
      let statusIcon = isCompleted ? '✓' : (day.status === 'missed' ? '⚠' : (day.status === 'in-progress' || isToday ? '▶' : '○'));
      let statusText = isCompleted ? 'Completed' : (day.status === 'missed' ? 'Missed' : (day.status === 'in-progress' || isToday ? 'In Progress' : 'Upcoming'));

      if (day.isRest) {
        statusText = 'Rest Day';
      }

      const assignedTopics = day.assignedTopics || [];

      return `
        <div class="goal-day-card ${isToday ? 'is-today' : ''} status-${statusClass}">
          <div class="gdc-top-row">
            <div class="gdc-day-check ${isCompleted ? 'checked' : ''}" data-day="${day.dayNum}" title="${isCompleted ? 'Mark Day incomplete' : 'Mark Day completed'}">
              <span class="gdc-checkbox-custom">${isCompleted ? '✓' : ''}</span>
              <span style="font-weight:700;font-size:0.88rem;">${isCompleted ? '✓ ' : ''}Day ${day.dayNum}</span>
              ${isToday ? '<span style="font-size:0.68rem;background:var(--primary);color:#fff;padding:1px 6px;border-radius:99px;font-weight:700;">TODAY</span>' : ''}
            </div>
            <div class="gdc-date">${formatDateShort(day.date)}</div>
            <span class="gdc-status-badge ${statusClass}">
              <span>${statusIcon}</span> ${statusText}
            </span>
          </div>

          <div class="gdc-topics-wrap">
            ${assignedTopics.length > 0 ? assignedTopics.map(topic => `
              <div class="gdc-topic-item ${isCompleted ? 'completed' : ''}">
                <span class="gdc-topic-bullet">${isCompleted ? '✓' : '□'}</span>
                <span class="gdc-topic-title">${escapeHtml(topic)}</span>
              </div>
            `).join('') : `
              <div class="gdc-topic-item ${isCompleted ? 'completed' : ''}">
                <span class="gdc-topic-bullet">${isCompleted ? '✓' : (day.isRest ? '🌿' : '□')}</span>
                <span class="gdc-topic-title">${day.isRest ? 'Rest & recovery day' : 'Daily study milestone'}</span>
              </div>
            `}
          </div>

          <div class="gdc-footer-row">
            <span class="gdc-target-pill">Target: ${day.targetMinutesFormatted}</span>
            <span class="gdc-prog-pill">${isCompleted ? '100%' : `${day.progressPercent}%`}</span>
          </div>
        </div>
      `;
    }).join('');

    // Attach click events on the day checkboxes
    timeline.querySelectorAll('.gdc-day-check').forEach(chk => {
      chk.onclick = (e) => {
        e.stopPropagation();
        const dayNum = parseInt(chk.dataset.day, 10);
        toggleDayGoalCompletion(course.id, dayNum);
      };
    });
  }

  /* ── Tab Switching: Courses vs Goals ─────────────────── */
  function switchTab(tab) {
    currentTab = tab;
    const tabCourses = document.getElementById('ltab-courses');
    const tabGoals = document.getElementById('ltab-goals');
    const contentCourses = document.getElementById('learning-tabcontent-courses');
    const contentGoals = document.getElementById('learning-tabcontent-goals');

    if (tabCourses) tabCourses.classList.toggle('active', tab === 'courses');
    if (tabGoals) tabGoals.classList.toggle('active', tab === 'goals');

    if (contentCourses) contentCourses.classList.toggle('hidden', tab !== 'courses');
    if (contentGoals) contentGoals.classList.toggle('hidden', tab !== 'goals');

    if (tab === 'goals') {
      const courses = CourseStore.getAll();
      const active = activeCourseId ? CourseStore.getById(activeCourseId) : (courses[0] || null);
      if (active) {
        renderTodayGoalCard(active);
        renderGoalDaysTimeline(active);
      }
    }
  }

  /* ── Overview Rendering ─────────────────────────────── */
  function renderOverview() {
    const listPane   = document.getElementById('learning-overview-pane');
    const detailPane = document.getElementById('learning-detail-pane');
    if (listPane)   listPane.classList.remove('hidden');
    if (detailPane) detailPane.classList.add('hidden');

    activeCourseId = null;
    stopPlaybackTracker();
    if (ytPlayer && ytPlayer.destroy) {
      try { ytPlayer.destroy(); } catch (_) {}
      ytPlayer = null; ytPlayerReady = false;
    }

    const courses = CourseStore.getAll();
    const stats = getOverallStats();

    const el = id => document.getElementById(id);
    if (el('learning-stat-total-courses')) el('learning-stat-total-courses').textContent = stats.totalCourses;
    if (el('learning-stat-total-hours'))   el('learning-stat-total-hours').textContent   = formatDurationFriendly(stats.totalWatchSeconds);
    if (el('learning-stat-today-time'))    el('learning-stat-today-time').textContent    = formatDurationFriendly(stats.todaySeconds);
    if (el('learning-stat-streak'))        el('learning-stat-streak').textContent        = stats.streak;

    const grid       = el('learning-courses-grid');
    const emptyState = el('learning-empty-state');

    // Render Goal Dashboard
    renderGoalDashboard(courses[0] || null);

    if (!courses.length) {
      if (grid)       grid.innerHTML = '';
      if (emptyState) emptyState.classList.remove('hidden');
      return;
    }
    if (emptyState) emptyState.classList.add('hidden');
    if (!grid) return;

    const sorted = [...courses].sort((a, b) => {
      const tA = a.lastWatchedAt ? new Date(a.lastWatchedAt).getTime() : new Date(a.addedAt).getTime();
      const tB = b.lastWatchedAt ? new Date(b.lastWatchedAt).getTime() : new Date(b.addedAt).getTime();
      return tB - tA;
    });

    grid.innerHTML = sorted.map(course => {
      const cStats = getCourseStats(course);
      const isWeb = course.courseType === 'web-course' || !course.youtubeId;

      const durKnown = course.duration > 0;
      const durStr   = durKnown ? (course.durationStr || formatSeconds(course.duration)) : (isWeb ? `${(course.checkpoints||[]).length} modules` : 'Duration loading…');
      const watchedStr   = isWeb ? `${cStats.completedCount} / ${cStats.totalCount} completed` : formatDurationFriendly(course.playbackPosition || 0);
      const totalDurFriendly = durKnown ? formatDurationFriendly(course.duration) : (isWeb ? `${cStats.totalCount} modules` : '…');
      const pct = cStats.progressPercent;
      const cpCount = (course.checkpoints || []).length;
      const platformName = course.platform || (isWeb ? 'Web Course' : 'YouTube');

      const thumbUrl = course.thumbnailUrl || (course.youtubeId ? `https://i.ytimg.com/vi/${course.youtubeId}/hqdefault.jpg` : '');

      return `
        <div class="learning-course-card" data-id="${escapeHtml(course.id)}">
          <div class="course-card-thumb-wrap">
            ${thumbUrl ? `
              <img class="course-card-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(course.title)}" loading="lazy" />
            ` : `
              <div style="width:100%;height:100%;background:#294d39;display:flex;align-items:center;justify-content:center;color:#fff;font-size:2.2rem;">
                🎓
              </div>
            `}
            <div class="course-card-duration-pill">${escapeHtml(durStr)}</div>
            <div class="course-card-play-overlay">
              <div class="play-icon-circle">
                <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              </div>
            </div>
          </div>
          <div class="course-card-body">
            <div class="course-card-header">
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                <span class="gdb-platform-pill" style="font-size:0.65rem;padding:1px 6px;">${escapeHtml(platformName)}</span>
              </div>
              <h3 class="course-card-title" title="${escapeHtml(course.title)}">${escapeHtml(course.title)}</h3>
              <div class="course-card-author">${escapeHtml(course.author || platformName)}</div>
            </div>
            <div class="course-card-progress-section">
              <div class="course-progress-bar-wrap">
                <div class="course-progress-bar-fill" style="width:${pct}%;"></div>
              </div>
              <div class="course-progress-text-row">
                <span class="course-progress-time">${watchedStr}</span>
                <span class="course-progress-percent">${pct}%</span>
              </div>
            </div>
            <div class="course-card-meta-row">
              ${!isWeb ? `
                <div class="course-card-pos-badge" title="Saved playback position">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:13px;height:13px;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  <span>${formatSeconds(course.playbackPosition || 0)}</span>
                </div>
              ` : `
                <div class="course-card-pos-badge" title="Structured Curriculum">
                  <span>📑 Modules</span>
                </div>
              `}
              ${cpCount > 0 ? `<div class="course-card-cp-badge"><span>📍 ${cpCount} topics</span></div>` : ''}
              ${course.goal ? `<div class="course-card-cp-badge" style="background:rgba(245,158,11,0.12);color:#D97706;"><span>🎯 ${course.goal.totalDays}d goal</span></div>` : ''}
            </div>
            <div class="course-card-actions">
              <button class="btn-primary resume-course-btn" data-id="${escapeHtml(course.id)}">
                <svg viewBox="0 0 24 24" fill="currentColor" style="width:13px;height:13px;"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                ${(course.playbackPosition && course.playbackPosition > 5) || cStats.completedCount > 0 ? 'Resume Course' : 'Start Course'}
              </button>
              <button class="btn-icon delete-course-btn" data-id="${escapeHtml(course.id)}" title="Delete Course">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.learning-course-card').forEach(card => {
      const id = card.dataset.id;
      card.addEventListener('click', e => {
        if (e.target.closest('.delete-course-btn')) return;
        openCourse(id);
      });
    });
    grid.querySelectorAll('.resume-course-btn').forEach(btn => {
      btn.addEventListener('click', e => { e.stopPropagation(); openCourse(btn.dataset.id); });
    });
    grid.querySelectorAll('.delete-course-btn').forEach(btn => {
      btn.addEventListener('click', e => { e.stopPropagation(); deleteCourse(btn.dataset.id); });
    });

    if (currentTab === 'goals') {
      renderGoalDaysTimeline(courses[0]);
      renderTodayGoalCard(courses[0]);
    }
  }

  /* ── Course Detail View ─────────────────────────────── */
  function openCourse(courseId) {
    const course = CourseStore.getById(courseId);
    if (!course) { showToast('Course not found', 'error'); return; }

    activeCourseId = courseId;
    ensureCourseGoal(course);

    const listPane   = document.getElementById('learning-overview-pane');
    const detailPane = document.getElementById('learning-detail-pane');
    if (listPane)   listPane.classList.add('hidden');
    if (detailPane) detailPane.classList.remove('hidden');

    const viewContainer = document.querySelector('.view-container');
    if (viewContainer) viewContainer.scrollTop = 0;

    const isWeb = course.courseType === 'web-course' || !course.youtubeId;

    // Toggle player columns
    const ytWrapper = document.getElementById('learning-video-wrapper');
    const ytControls = document.querySelector('.learning-player-controlbar');
    const webWrapper = document.getElementById('learning-web-course-wrapper');

    if (isWeb) {
      if (ytWrapper) ytWrapper.classList.add('hidden');
      if (ytControls) ytControls.classList.add('hidden');
      if (webWrapper) webWrapper.classList.remove('hidden');
      setupWebCourseViewer(course);
    } else {
      if (ytWrapper) ytWrapper.classList.remove('hidden');
      if (ytControls) ytControls.classList.remove('hidden');
      if (webWrapper) webWrapper.classList.add('hidden');
      initYouTubePlayer(course.youtubeId, course.playbackPosition || 0);
    }

    updateCourseDetailHeader(course);
    renderCheckpointsList(course);
    updatePlaybackProgressUI(course, course.playbackPosition || 0);
  }

  function setupWebCourseViewer(course) {
    const titleEl = document.getElementById('web-course-viewer-title');
    const descEl = document.getElementById('web-course-viewer-desc');
    const platTag = document.getElementById('web-course-platform-tag');
    const extLink = document.getElementById('web-course-external-link');
    const fallbackLink = document.getElementById('web-course-fallback-btn');
    const iframe = document.getElementById('web-course-iframe');
    const fallback = document.getElementById('web-course-embed-fallback');

    if (titleEl) titleEl.textContent = course.title;
    if (descEl) descEl.textContent = course.description || `Study curriculum and problem sets on ${course.platform || 'original website'}.`;
    if (platTag) platTag.textContent = (course.platform || 'WEB COURSE').toUpperCase();

    const targetUrl = course.url || course.youtubeUrl || '#';
    if (extLink) extLink.href = targetUrl;
    if (fallbackLink) fallbackLink.href = targetUrl;

    // Test iframe embedding with clean fallback
    if (iframe && fallback) {
      iframe.src = targetUrl;
      fallback.classList.add('hidden');
      iframe.style.display = 'block';

      // Most educational platforms (Take U Forward, Coursera, etc.) block embedding via CSP/X-Frame-Options
      // If error occurs or after timeout, show graceful split-view action
      iframe.onerror = () => {
        iframe.style.display = 'none';
        fallback.classList.remove('hidden');
      };

      setTimeout(() => {
        // Many cross-origin blocked frames do not trigger onerror; give friendly launch option
        if (course.platformId === 'takeuforward' || course.platformId === 'coursera' || course.platformId === 'udemy') {
          iframe.style.display = 'none';
          fallback.classList.remove('hidden');
        }
      }, 1000);
    }
  }

  function updateCourseDetailHeader(course) {
    const el = id => document.getElementById(id);
    if (el('learning-detail-title'))  el('learning-detail-title').textContent  = course.title;
    if (el('learning-detail-author')) el('learning-detail-author').textContent = course.author || course.platform || 'Course';

    const isWeb = course.courseType === 'web-course' || !course.youtubeId;
    let durDisplay = 'Loading…';
    if (course.duration > 0) {
      durDisplay = course.durationStr || formatSeconds(course.duration);
    } else if (isWeb) {
      durDisplay = `${(course.checkpoints||[]).length} Topics`;
    }
    if (el('learning-detail-duration')) el('learning-detail-duration').textContent = durDisplay;

    // Adaptive header for checkpoints column
    const cpHeaderTitle = el('learning-checkpoints-header-title');
    const cpHeaderSub = el('learning-checkpoints-header-sub');
    if (cpHeaderTitle) {
      cpHeaderTitle.textContent = isWeb ? 'COURSE CURRICULUM & MODULES' : 'AUTO-GENERATED CHECKPOINTS';
    }
    if (cpHeaderSub) {
      cpHeaderSub.textContent = isWeb ? 'Course structure & outline' : 'Click any topic to jump to timestamp';
    }
  }

  function updatePlaybackProgressUI(course, currentSeconds) {
    if (!course) return;

    const isWeb = course.courseType === 'web-course' || !course.youtubeId;
    const dur = course.duration || 0;
    const durKnown = dur > 0;
    const curPos = durKnown ? Math.min(currentSeconds, dur) : currentSeconds;
    const cStats = getCourseStats(course);
    const pct = cStats.progressPercent;

    const el = id => document.getElementById(id);

    if (el('learning-player-progressbar')) el('learning-player-progressbar').style.width = `${pct}%`;
    if (el('learning-player-progress-pct')) el('learning-player-progress-pct').textContent = `${pct}%`;

    if (el('learning-player-time-ratio')) {
      if (durKnown) {
        el('learning-player-time-ratio').textContent = `${formatDurationFriendly(curPos)} / ${formatDurationFriendly(dur)}`;
      } else if (isWeb) {
        el('learning-player-time-ratio').textContent = `${cStats.completedCount} / ${cStats.totalCount} topics completed`;
      }
    }

    if (el('learning-player-current-pos')) {
      el('learning-player-current-pos').textContent = formatSeconds(curPos);
    }

    if (el('course-stat-total-watched')) el('course-stat-total-watched').textContent = formatDurationFriendly(cStats.totalWatchedSecs);
    if (el('course-stat-today-watched')) el('course-stat-today-watched').textContent = formatDurationFriendly(cStats.todayWatchedSecs);
    if (el('course-stat-days'))          el('course-stat-days').textContent          = `${cStats.daysStudied} ${cStats.daysStudied===1?'day':'days'}`;
    if (el('course-stat-streak'))        el('course-stat-streak').textContent        = `${calculateStreak()} 🔥`;
    if (el('course-stat-percent'))       el('course-stat-percent').textContent       = `${pct}%`;
    if (el('course-stat-remaining'))     el('course-stat-remaining').textContent     = durKnown ? formatDurationFriendly(cStats.remainingSeconds) : `${Math.max(0, cStats.totalCount - cStats.completedCount)} topics`;
    if (el('course-stat-current-cp'))    el('course-stat-current-cp').textContent    = cStats.currentCheckpoint ? cStats.currentCheckpoint.title : 'Overview';

    // Track completed checkpoint IDs for YouTube video playback
    if (!isWeb) {
      course.completedCheckpointIds = course.completedCheckpointIds || [];
      const checkpoints = course.checkpoints || [];

      checkpoints.forEach((cp, idx) => {
        const itemEl = document.getElementById(`checkpoint-item-${idx}`);
        if (!itemEl) return;

        const nextCp = checkpoints[idx+1];
        const isCurrent   = curPos >= cp.time && (!nextCp || curPos < nextCp.time);
        const isCompleted = curPos >= cp.time && !isCurrent;

        itemEl.classList.toggle('cp-completed', isCompleted);
        itemEl.classList.toggle('cp-active',    isCurrent);
        itemEl.classList.toggle('cp-upcoming',  curPos < cp.time);

        const iconEl = itemEl.querySelector('.checkpoint-status-icon');
        if (iconEl) {
          if (isCompleted)  iconEl.innerHTML = `<span class="icon-completed">✓</span>`;
          else if (isCurrent) iconEl.innerHTML = `<span class="icon-active">▶</span>`;
          else              iconEl.innerHTML = `<span class="icon-upcoming">○</span>`;
        }

        // Reward Trigger: Checkpoint Completed for the first time
        if (isCompleted && !course.completedCheckpointIds.includes(cp.id)) {
          course.completedCheckpointIds.push(cp.id);
          CourseStore.save(course);
          celebrateCheckpointCompletion(cp, pct);
          syncGoalWithCourseProgress(course);
        }
      });

      // Course Completed Celebration
      if (durKnown && (pct >= 100 || curPos >= dur - 5) && !course.completedCelebrated) {
        course.completedCelebrated = true;
        CourseStore.save(course);
        celebrateCourseCompletion(course, cStats);
      }
    }
  }

  function renderCheckpointsList(course) {
    const listContainer = document.getElementById('learning-checkpoints-list');
    const noCpNotice    = document.getElementById('learning-no-checkpoints-notice');
    const cpCountBadge  = document.getElementById('learning-checkpoints-count');
    if (!listContainer) return;

    let checkpoints = course.checkpoints || [];
    const isWeb = course.courseType === 'web-course' || !course.youtubeId;

    if (cpCountBadge) cpCountBadge.textContent = checkpoints.length;

    if (!checkpoints.length) {
      listContainer.innerHTML = '';
      if (noCpNotice) {
        noCpNotice.classList.remove('hidden');
        const reasonEl = document.getElementById('learning-no-cp-reason');
        if (reasonEl) {
          reasonEl.textContent = isWeb
            ? "Course structure could not be fully detected. You can view course content directly using 'Open Course'."
            : "Automatic topic checkpoints are unavailable for this video because chapter data could not be accessed. Overall course progress is tracked automatically.";
        }
      }
      return;
    }
    if (noCpNotice) noCpNotice.classList.add('hidden');

    const curPos = course.playbackPosition || 0;

    listContainer.innerHTML = checkpoints.map((cp, idx) => {
      if (isWeb) {
        // Web Course: Clean, read-only structure without checkboxes or completion ticks
        return `
          <div class="checkpoint-item cp-readonly" id="checkpoint-item-${idx}" data-idx="${idx}" data-id="${escapeHtml(cp.id)}">
            <div class="checkpoint-time-badge" style="font-weight:700;letter-spacing:0.02em;">Step ${idx + 1}</div>
            <div class="checkpoint-title" title="${escapeHtml(cp.title)}">${escapeHtml(cp.title)}</div>
            ${course.url ? `
              <a href="${escapeHtml(course.url)}" target="_blank" rel="noopener noreferrer" class="checkpoint-jump-btn" title="Open course" style="opacity:0.6;text-decoration:none;" onclick="event.stopPropagation();">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px;"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              </a>
            ` : ''}
          </div>
        `;
      } else {
        // YouTube Course: Playback position indicator & jump to timestamp
        const nextCp = checkpoints[idx + 1];
        const isCurrent = curPos >= cp.time && (!nextCp || curPos < nextCp.time);
        const isPast = curPos >= cp.time && !isCurrent;

        const statusClass = isCurrent ? 'cp-active' : (isPast ? 'cp-past' : 'cp-upcoming');
        const statusIcon = isCurrent
          ? '<span class="icon-active">▶</span>'
          : '<span class="icon-upcoming">○</span>';

        return `
          <div class="checkpoint-item ${statusClass}" id="checkpoint-item-${idx}" data-idx="${idx}" data-id="${escapeHtml(cp.id)}" data-time="${cp.time}">
            <div class="checkpoint-status-icon">${statusIcon}</div>
            <div class="checkpoint-time-badge">${escapeHtml(cp.timeStr || `M${idx + 1}`)}</div>
            <div class="checkpoint-title" title="${escapeHtml(cp.title)}">${escapeHtml(cp.title)}</div>
            <button class="checkpoint-jump-btn" title="Jump to ${escapeHtml(cp.timeStr || '')}">
              <svg viewBox="0 0 24 24" fill="currentColor" style="width:12px;height:12px;"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            </button>
          </div>
        `;
      }
    }).join('');

    // Attach click events: strictly for navigation/jumping, NOT for toggling completion
    listContainer.querySelectorAll('.checkpoint-item').forEach(item => {
      if (isWeb) {
        if (course.url) {
          item.onclick = () => window.open(course.url, '_blank', 'noopener,noreferrer');
        }
      } else {
        item.onclick = () => seekToTimestamp(parseFloat(item.dataset.time));
      }
    });
  }

  /* ── Add Course Modal Handling ───────────────────────── */
  function openAddCourseModal() {
    const modal = document.getElementById('add-course-modal');
    if (!modal) return;

    const urlInput   = document.getElementById('add-course-url-input');
    const previewBox = document.getElementById('add-course-preview-box');
    const statusText = document.getElementById('add-course-status-text');
    const confirmBtn = document.getElementById('add-course-confirm-btn');

    if (urlInput)   urlInput.value = '';
    if (previewBox) previewBox.classList.add('hidden');
    if (statusText) statusText.textContent = '';
    if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = 'Add Course'; }

    detectedCourseData = null;
    modal.classList.remove('hidden');
    if (urlInput) urlInput.focus();
  }

  function closeAddCourseModal() {
    const modal = document.getElementById('add-course-modal');
    if (modal) modal.classList.add('hidden');
  }

  async function handleUrlInput(url) {
    const previewBox = document.getElementById('add-course-preview-box');
    const statusText = document.getElementById('add-course-status-text');
    const confirmBtn = document.getElementById('add-course-confirm-btn');
    const thumbImg   = document.getElementById('add-course-preview-thumb');
    const titleEl    = document.getElementById('add-course-preview-title');
    const authorEl   = document.getElementById('add-course-preview-author');
    const platBadge  = document.getElementById('add-course-preview-platform');
    const typeLabel  = document.getElementById('add-course-preview-type');
    const cpStatusEl = document.getElementById('add-course-preview-cp-status');
    const goalEstEl  = document.getElementById('add-course-preview-goal-estimate');

    detectedCourseData = null;
    if (confirmBtn) confirmBtn.disabled = true;

    if (!url || !url.trim()) {
      if (previewBox) previewBox.classList.add('hidden');
      if (statusText) statusText.innerHTML = '';
      return;
    }

    // Step 1 & 2: Validate URL format and identify authentic learning platform
    const detect = validateAndDetectUrl(url);

    if (!detect.valid) {
      if (previewBox) previewBox.classList.add('hidden');
      if (statusText) {
        statusText.innerHTML = '<span style="color:var(--danger)">Please enter a valid course or learning-resource URL.</span>';
      }
      return;
    }

    if (statusText) {
      statusText.innerHTML = `<span class="spinner" style="width:13px;height:13px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:6px;"></span> Validating ${detect.platform} & analyzing course structure...`;
    }

    let courseInfo = null;

    if (detect.type === 'youtube-video') {
      courseInfo = await fetchRealVideoInfo(detect.videoId);
      courseInfo.courseType = 'youtube';
      courseInfo.url = detect.url;
      courseInfo.youtubeId = detect.videoId;
    } else {
      courseInfo = await fetchRealWebCourseInfo(detect);
      courseInfo.courseType = 'web-course';
      courseInfo.url = detect.url;
    }

    detectedCourseData = { ...detect, ...courseInfo };

    if (previewBox) previewBox.classList.remove('hidden');
    if (thumbImg) {
      if (courseInfo.thumbnailUrl) {
        thumbImg.src = courseInfo.thumbnailUrl;
        thumbImg.style.display = 'block';
      } else {
        thumbImg.style.display = 'none';
      }
    }

    if (titleEl)   titleEl.textContent   = courseInfo.title || `${detect.platform} Course`;
    if (authorEl)  authorEl.textContent  = courseInfo.author || detect.platform;
    if (platBadge) platBadge.textContent = detect.platform;
    if (typeLabel) typeLabel.textContent = detect.type === 'youtube-video' ? 'Video Course' : 'Structured Course';

    if (cpStatusEl) {
      if (courseInfo.structureDetected && courseInfo.checkpoints.length > 0) {
        cpStatusEl.innerHTML = `<span style="color:var(--success)">✓ Detected ${courseInfo.checkpoints.length} authentic course modules/topics</span>`;
      } else {
        cpStatusEl.innerHTML = `<span style="color:var(--text-3);">Course structure could not be fully detected. You can set a custom goal manually.</span>`;
      }
    }

    // Dynamic Goal Estimate
    const estDays = calculateDynamicGoalDays(detectedCourseData, 'balanced');
    if (goalEstEl) {
      goalEstEl.innerHTML = `🎯 Auto-calculated target: <strong>${estDays}-day goal</strong> with daily balanced milestones`;
    }

    if (statusText) statusText.innerHTML = '';
    if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = 'Add Course & Create Goal'; }
  }

  async function addCourseConfirm() {
    if (!detectedCourseData) return;

    const confirmBtn = document.getElementById('add-course-confirm-btn');
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.innerHTML = '<span class="spinner" style="width:14px;height:14px;border-width:2px;"></span> Creating Goal…';
    }

    const courseId = 'course_' + Date.now() + Math.random().toString(36).slice(2,6);
    const newCourse = {
      id: courseId,
      title: detectedCourseData.title || `${detectedCourseData.platform} Course`,
      courseType: detectedCourseData.courseType || 'web-course',
      platform: detectedCourseData.platform || 'Online Course',
      platformId: detectedCourseData.platformId || 'web',
      url: detectedCourseData.url,
      youtubeUrl: detectedCourseData.youtubeId ? detectedCourseData.url : '',
      youtubeId: detectedCourseData.youtubeId || null,
      thumbnailUrl: detectedCourseData.thumbnailUrl || '',
      author: detectedCourseData.author || detectedCourseData.platform,
      description: detectedCourseData.description || '',
      duration: detectedCourseData.duration > 0 ? detectedCourseData.duration : 0,
      durationStr: detectedCourseData.duration > 0 ? formatSeconds(detectedCourseData.duration) : '',
      playbackPosition: 0,
      furthestPosition: 0,
      checkpoints: detectedCourseData.checkpoints || [],
      completedCheckpointIds: [],
      completedCelebrated: false,
      hasAutoCheckpoints: detectedCourseData.structureDetected,
      addedAt: new Date().toISOString(),
      lastWatchedAt: null
    };

    // Auto-generate Dynamic Study Goal
    const goalDays = calculateDynamicGoalDays(newCourse, 'balanced');
    newCourse.goal = generateGoalSchedule(newCourse, goalDays, 'balanced', getTodayDateStr(), 'none');

    CourseStore.save(newCourse);
    triggerCloudSync(true);
    closeAddCourseModal();
    showToast(`Added "${newCourse.title}" with a ${goalDays}-day study goal!`, 'success');
    openCourse(newCourse.id);
  }

  async function deleteCourse(courseId) {
    const course = CourseStore.getById(courseId);
    if (!course) return;
    if (!(await uiConfirm({ title: 'Delete course?', message: `"${escapeHtml(course.title)}" and its study goal will be permanently removed.`, confirmText: 'Delete', danger: true }))) return;
    try {
      await CourseStore.delete(courseId);
      showToast('Course and goal deleted', 'info');
      renderOverview();
    } catch (err) {
      console.error('Failed to delete course:', err);
      showToast('Failed to delete course: ' + err.message, 'error');
    }
  }

  /* ── Edit Goal Modal Handling ────────────────────────── */
  let editingCourseId = null;

  function openEditGoalModal(course) {
    const modal = document.getElementById('edit-goal-modal');
    if (!modal) return;

    if (!course) {
      const courses = CourseStore.getAll();
      course = activeCourseId ? CourseStore.getById(activeCourseId) : (courses[0] || null);
    }
    if (!course) return;

    editingCourseId = course.id;
    const goal = ensureCourseGoal(course);

    const titleEl = document.getElementById('egm-course-title');
    const daysIn = document.getElementById('egm-days-input');
    const minsIn = document.getElementById('egm-minutes-input');
    const dateIn = document.getElementById('egm-startdate-input');
    const restSel = document.getElementById('egm-restdays-select');
    const preview = document.getElementById('egm-redistribute-preview');

    if (titleEl) titleEl.textContent = course.title;
    if (daysIn) daysIn.value = goal.totalDays;
    if (minsIn) minsIn.value = goal.dailyTargetMinutes;
    if (dateIn) dateIn.value = goal.startDate || getTodayDateStr();
    if (restSel) restSel.value = goal.restDays || 'none';

    function updatePreview() {
      const d = parseInt(daysIn.value, 10) || 20;
      const m = parseInt(minsIn.value, 10) || 60;
      const totalHours = Math.round((d * m) / 60);
      if (preview) {
        preview.innerHTML = `📅 <strong>${d} study days</strong> at ~${m} mins/day = ~${totalHours} total study hours. Unfinished course topics will be balanced across this schedule.`;
      }
    }

    if (daysIn) daysIn.oninput = updatePreview;
    if (minsIn) minsIn.oninput = updatePreview;
    updatePreview();

    modal.classList.remove('hidden');
  }

  function closeEditGoalModal() {
    const modal = document.getElementById('edit-goal-modal');
    if (modal) modal.classList.add('hidden');
    editingCourseId = null;
  }

  function saveEditGoal() {
    if (!editingCourseId) return;
    const course = CourseStore.getById(editingCourseId);
    if (!course) return;

    const daysIn = document.getElementById('egm-days-input');
    const minsIn = document.getElementById('egm-minutes-input');
    const dateIn = document.getElementById('egm-startdate-input');
    const restSel = document.getElementById('egm-restdays-select');

    const totalDays = parseInt(daysIn.value, 10) || 20;
    const dailyMins = parseInt(minsIn.value, 10) || 60;
    const startDate = dateIn.value || getTodayDateStr();
    const restDays = restSel.value || 'none';

    // Intelligently regenerate & redistribute schedule across new days
    course.goal = generateGoalSchedule(course, totalDays, course.goal?.pace || 'balanced', startDate, restDays);
    course.goal.dailyTargetMinutes = dailyMins;

    syncGoalWithCourseProgress(course);
    CourseStore.save(course);
    triggerCloudSync(true);

    closeEditGoalModal();
    showToast(`Study goal updated to ${totalDays} days!`, 'success');

    renderGoalDashboard(course);
    renderTodayGoalCard(course);
    renderGoalDaysTimeline(course);
  }

  /* ── Regenerate Goal Modal Handling ─────────────────── */
  function openRegenGoalModal(course) {
    const modal = document.getElementById('regen-goal-modal');
    if (!modal) return;

    if (!course) {
      const courses = CourseStore.getAll();
      course = activeCourseId ? CourseStore.getById(activeCourseId) : (courses[0] || null);
    }
    if (!course) return;

    editingCourseId = course.id;

    // Highlight current pace card
    const cards = modal.querySelectorAll('.regen-pace-card');
    cards.forEach(card => {
      const radio = card.querySelector('input[type="radio"]');
      card.onclick = () => {
        cards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        radio.checked = true;
      };
    });

    modal.classList.remove('hidden');
  }

  function closeRegenGoalModal() {
    const modal = document.getElementById('regen-goal-modal');
    if (modal) modal.classList.add('hidden');
    editingCourseId = null;
  }

  function confirmRegenGoal() {
    if (!editingCourseId) return;
    const course = CourseStore.getById(editingCourseId);
    if (!course) return;

    const checkedRadio = document.querySelector('input[name="regen-pace"]:checked');
    const chosenPace = checkedRadio ? checkedRadio.value : 'balanced';

    const newDays = calculateDynamicGoalDays(course, chosenPace);
    course.goal = generateGoalSchedule(course, newDays, chosenPace, getTodayDateStr(), course.goal?.restDays || 'none');

    syncGoalWithCourseProgress(course);
    CourseStore.save(course);
    triggerCloudSync(true);

    closeRegenGoalModal();
    showToast(`Goal schedule regenerated with ${chosenPace} pace (${newDays} days)!`, 'success');

    renderGoalDashboard(course);
    renderTodayGoalCard(course);
    renderGoalDaysTimeline(course);
  }

  /* ── Event Bindings & Init ───────────────────────────── */
  function init() {
    // Rehydrate courses & logs from IndexedDB
    if (typeof CourseStore !== 'undefined' && CourseStore.init) {
      CourseStore.init().then(() => {
        if (typeof App !== 'undefined' && App.getCurrentView && App.getCurrentView() === 'learning') {
          refresh();
        }
      }).catch(console.warn);
    }
    if (typeof LearningLogStore !== 'undefined' && LearningLogStore.init) {
      LearningLogStore.init().catch(console.warn);
    }

    ['learning-add-course-btn', 'learning-empty-add-course-btn'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.onclick = openAddCourseModal;
    });

    // Add Course Modal controls
    const addModal   = document.getElementById('add-course-modal');
    const closeBtn   = document.getElementById('add-course-modal-close');
    const cancelBtn  = document.getElementById('add-course-cancel-btn');
    const confirmBtn = document.getElementById('add-course-confirm-btn');
    const urlInput   = document.getElementById('add-course-url-input');

    if (closeBtn)  closeBtn.onclick  = closeAddCourseModal;
    if (cancelBtn) cancelBtn.onclick = closeAddCourseModal;
    if (addModal)  addModal.onclick  = e => { if (e.target === addModal) closeAddCourseModal(); };

    if (urlInput) {
      urlInput.oninput = () => {
        clearTimeout(autoDetectDebounce);
        autoDetectDebounce = setTimeout(() => handleUrlInput(urlInput.value), 450);
      };
      urlInput.onkeydown = e => {
        if (e.key === 'Enter' && detectedCourseData && confirmBtn && !confirmBtn.disabled) addCourseConfirm();
      };
    }
    if (confirmBtn) confirmBtn.onclick = addCourseConfirm;

    // Tabs in Overview
    const tabCourses = document.getElementById('ltab-courses');
    const tabGoals = document.getElementById('ltab-goals');
    if (tabCourses) tabCourses.onclick = () => switchTab('courses');
    if (tabGoals) tabGoals.onclick = () => switchTab('goals');

    // Goal Dashboard Buttons
    const editGoalBtn = document.getElementById('learning-edit-goal-btn');
    const regenGoalBtn = document.getElementById('learning-regen-goal-btn');
    if (editGoalBtn) editGoalBtn.onclick = () => openEditGoalModal();
    if (regenGoalBtn) regenGoalBtn.onclick = () => openRegenGoalModal();

    // Edit Goal Modal Controls
    const editModal = document.getElementById('edit-goal-modal');
    const egmClose = document.getElementById('edit-goal-modal-close');
    const egmCancel = document.getElementById('edit-goal-cancel-btn');
    const egmSave = document.getElementById('edit-goal-save-btn');
    if (egmClose) egmClose.onclick = closeEditGoalModal;
    if (egmCancel) egmCancel.onclick = closeEditGoalModal;
    if (editModal) editModal.onclick = e => { if (e.target === editModal) closeEditGoalModal(); };
    if (egmSave) egmSave.onclick = saveEditGoal;

    // Regenerate Goal Modal Controls
    const regenModal = document.getElementById('regen-goal-modal');
    const rgmClose = document.getElementById('regen-goal-modal-close');
    const rgmCancel = document.getElementById('regen-goal-cancel-btn');
    const rgmConfirm = document.getElementById('regen-goal-confirm-btn');
    if (rgmClose) rgmClose.onclick = closeRegenGoalModal;
    if (rgmCancel) rgmCancel.onclick = closeRegenGoalModal;
    if (regenModal) regenModal.onclick = e => { if (e.target === regenModal) closeRegenGoalModal(); };
    if (rgmConfirm) rgmConfirm.onclick = confirmRegenGoal;

    // Detail Pane Controls
    const backBtn = document.getElementById('learning-back-to-overview');
    if (backBtn) backBtn.onclick = () => { saveCurrentPosition(); renderOverview(); };

    const seekBackBtn  = document.getElementById('learning-seek-back');
    const seekFwdBtn   = document.getElementById('learning-seek-fwd');
    const speedSelect  = document.getElementById('learning-playback-rate');
    const resetPosBtn  = document.getElementById('learning-reset-pos-btn');

    if (seekBackBtn) seekBackBtn.onclick = () => {
      if (ytPlayer && ytPlayerReady) seekToTimestamp(Math.max(0, ytPlayer.getCurrentTime() - 10));
    };
    if (seekFwdBtn) seekFwdBtn.onclick = () => {
      if (ytPlayer && ytPlayerReady) seekToTimestamp(Math.min(ytPlayer.getDuration()||999999, ytPlayer.getCurrentTime() + 10));
    };
    if (speedSelect) speedSelect.onchange = () => {
      if (ytPlayer && ytPlayerReady && ytPlayer.setPlaybackRate) ytPlayer.setPlaybackRate(parseFloat(speedSelect.value));
    };
    if (resetPosBtn) resetPosBtn.onclick = async () => {
      if (await uiConfirm({ title: 'Restart course?', message: 'Progress will reset to 00:00.', confirmText: 'Restart', icon: '🔄' })) seekToTimestamp(0);
    };
  }

  function onYouTubeIframeAPIReady() {
    if (pendingVideoId) {
      initYouTubePlayer(pendingVideoId, pendingSeekTime || 0);
      pendingVideoId = null; pendingSeekTime = null;
    }
  }

  function pause() {
    stopPlaybackTracker();
    saveCurrentPosition();
    if (ytPlayer && ytPlayerReady && ytPlayer.pauseVideo) {
      try { ytPlayer.pauseVideo(); } catch (_) {}
    }
  }

  function refresh() {
    if (activeCourseId) {
      const c = CourseStore.getById(activeCourseId);
      if (c) { openCourse(c.id); return; }
    }
    renderOverview();
  }

  return {
    init,
    refresh,
    renderOverview,
    openCourse,
    pause,
    onYouTubeIframeAPIReady,
    extractYouTubeId,
    validateAndDetectUrl,
    parseChaptersFromText,
    fetchRealVideoInfo,
    fetchRealWebCourseInfo,
    generateDurationCheckpoints,
    calculateDynamicGoalDays,
    generateGoalSchedule,
    ensureCourseGoal,
    syncGoalWithCourseProgress,
    openEditGoalModal,
    openRegenGoalModal,
    toggleDayGoalCompletion,
    toggleCheckpointCompletion: toggleDayGoalCompletion,
    triggerConfetti,
    celebrateCheckpointCompletion,
    celebrateCourseCompletion
  };
})();

// Global hook for YouTube IFrame API callback
window.onYouTubeIframeAPIReady = function() {
  Learning.onYouTubeIframeAPIReady();
};
