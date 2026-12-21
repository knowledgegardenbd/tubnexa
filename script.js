/* Tubnexa Frontend Demo
   Note: local browser prototype only. Real accounts, shared data and server uploads
   require a secure backend and database.
*/
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = "tubnexa_demo_v1";
  const state = {
    videos: [],
    liked: [],
    subscriptions: [],
    history: [],
    profile: { name: "Tubnexa Creator", handle: "@tubnexacreator", bio: "Welcome to my Tubnexa channel. Create. Share. Earn." },
    currentVideoId: null,
    authMode: "login",
    currentPage: "home"
  };

  const seedVideos = [
    {id:"sample-1",title:"Learn Something New Every Day",description:"A sample educational video card. Upload your own video to replace this demo content.",category:"Education",creator:"Tubnexa Creator",duration:"08:24",views:1200,likes:12,comments:[],sample:true,icon:"▶",subscribed:false},
    {id:"sample-2",title:"Beautiful Moments of Life",description:"A sample music category video.",category:"Music",creator:"Music World",duration:"12:10",views:850,likes:8,comments:[],sample:true,icon:"♫",subscribed:false},
    {id:"sample-3",title:"Technology of the Future",description:"A sample technology video.",category:"Technology",creator:"Digital World",duration:"15:32",views:2500,likes:31,comments:[],sample:true,icon:"⌘",subscribed:false},
    {id:"sample-4",title:"Gaming Highlights and Fun",description:"A sample gaming video.",category:"Gaming",creator:"Game Zone",duration:"10:45",views:5000,likes:45,comments:[],sample:true,icon:"🎮",subscribed:false}
  ];

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && Array.isArray(saved.videos)) {
        state.videos = saved.videos.filter(v => v && v.id && v.sample);
        state.liked = Array.isArray(saved.liked) ? saved.liked : [];
        state.subscriptions = Array.isArray(saved.subscriptions) ? saved.subscriptions : [];
        if (saved.profile) state.profile = {...state.profile, ...saved.profile};
      }
    } catch (e) { console.warn("Could not load Tubnexa demo data", e); }
    if (!state.videos.length) state.videos = seedVideos.map(v => ({...v}));
  }

  function saveState() {
    // Browser storage cannot persist selected video file bytes; uploaded files last for this page session.
    const safeVideos = state.videos.filter(v => v.sample);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        videos: safeVideos, liked: state.liked,
        subscriptions: state.subscriptions, profile: state.profile
      }));
    } catch (e) { showToast("Storage is full. Your new upload may not be saved after refresh."); }
  }

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function openDialog(id) { const d = $(id); if (d && !d.open) d.showModal(); }
  function closeDialog(id) { const d = $(id); if (d && d.open) d.close(); }

  function safeText(value) { return String(value ?? ""); }
  function initials(name) { return safeText(name).trim().charAt(0).toUpperCase() || "T"; }
  function escapeHTML(value) {
    return safeText(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  }

  function renderVideos(target, list) {
    target.innerHTML = "";
    list.forEach(video => {
      const card = document.createElement("article");
      card.className = "video-card";
      const thumb = document.createElement("div");
      thumb.className = "thumb";
      if (video.url) {
        const preview = document.createElement("video");
        preview.src = video.url;
        preview.muted = true;
        preview.preload = "metadata";
        preview.playsInline = true;
        thumb.appendChild(preview);
      } else {
        const icon = document.createElement("span");
        icon.className = "thumb-placeholder";
        icon.textContent = video.icon || "▶";
        thumb.appendChild(icon);
      }
      const duration = document.createElement("span");
      duration.className = "duration";
      duration.textContent = video.duration || "Video";
      thumb.appendChild(duration);
      thumb.addEventListener("click", () => openPlayer(video.id));
      const info = document.createElement("div");
      info.className = "video-info";
      const avatar = document.createElement("div");
      avatar.className = "channel-avatar";
      avatar.textContent = initials(video.creator);
      const details = document.createElement("div");
      details.className = "video-details";
      const title = document.createElement("h3");
      title.textContent = video.title;
      const creator = document.createElement("p");
      creator.textContent = video.creator;
      const meta = document.createElement("small");
      meta.textContent = `${Number(video.views || 0).toLocaleString()} views · ${video.category}`;
      details.append(title, creator, meta);
      const more = document.createElement("button");
      more.className = "card-menu";
      more.type = "button";
      more.textContent = "⋮";
      more.setAttribute("aria-label","Video options");
      more.addEventListener("click", () => showToast("Open a video to like, comment and share."));
      info.append(avatar, details, more);
      const footer = document.createElement("div");
      footer.className = "card-footer";
      const like = document.createElement("button");
      like.className = "mini-action";
      like.textContent = `${state.liked.includes(video.id) ? "♥" : "♡"} ${video.likes || 0}`;
      like.addEventListener("click", () => toggleLike(video.id));
      const comments = document.createElement("button");
      comments.className = "mini-action";
      comments.textContent = `▤ ${video.comments?.length || 0}`;
      comments.addEventListener("click", () => openPlayer(video.id));
      footer.append(like, comments);
      card.append(thumb, info, footer);
      card.addEventListener("dblclick", () => openPlayer(video.id));
      target.appendChild(card);
    });
  }

  function renderHome() {
    const active = document.querySelector(".chip.active");
    const category = active?.dataset.category || "All";
    const query = $("searchInput").value.trim().toLowerCase();
    const list = state.videos.filter(v => {
      const categoryMatch = category === "All" || v.category === category;
      const queryMatch = !query || `${v.title} ${v.creator} ${v.description} ${v.category}`.toLowerCase().includes(query);
      return categoryMatch && queryMatch;
    });
    renderVideos($("videoGrid"), list);
    $("emptyState").classList.toggle("hidden", list.length !== 0);
  }

  function findVideo(id) { return state.videos.find(v => v.id === id); }

  function toggleLike(id) {
    const video = findVideo(id);
    if (!video) return;
    const index = state.liked.indexOf(id);
    if (index >= 0) {
      state.liked.splice(index, 1);
      video.likes = Math.max(0, (video.likes || 0) - 1);
    } else {
      state.liked.push(id);
      video.likes = (video.likes || 0) + 1;
    }
    saveState();
    renderHome();
    if (state.currentVideoId === id) updatePlayer(video);
  }

  function updatePlayer(video) {
    $("playerTitle").textContent = video.title;
    $("playerCreator").textContent = video.creator;
    $("playerDescription").textContent = video.description || "";
    $("playerLikeCount").textContent = video.likes || 0;
    const liked = state.liked.includes(video.id);
    $("playerLike").classList.toggle("selected", liked);
    $("playerLike").querySelector("span").textContent = liked ? "Liked" : "Like";
    const subscribed = state.subscriptions.includes(video.creator);
    $("playerSubscribe").textContent = subscribed ? "✓ Subscribed" : "＋ Subscribe";
    $("playerSubscribe").classList.toggle("selected", subscribed);
    const list = $("commentList");
    list.innerHTML = "";
    (video.comments || []).slice().reverse().forEach(comment => {
      const item = document.createElement("div");
      item.className = "comment";
      const who = document.createElement("b");
      who.textContent = comment.name || "Viewer";
      const body = document.createElement("p");
      body.textContent = comment.text;
      item.append(who, body);
      list.appendChild(item);
    });
  }

  function openPlayer(id) {
    const video = findVideo(id);
    if (!video) return;
    state.currentVideoId = id;
    if (!state.history.includes(id)) state.history.unshift(id);
    $("playerVideo").pause();
    $("playerVideo").removeAttribute("src");
    $("playerVideo").load();
    if (video.url) {
      $("playerVideo").src = video.url;
      $("playerVideo").classList.remove("hidden");
    } else {
      $("playerVideo").removeAttribute("src");
      $("playerVideo").classList.add("hidden");
    }
    updatePlayer(video);
    openDialog("playerDialog");
    if (!video.sample) video.views = (video.views || 0) + 1;
  }

  function subscribeCurrent() {
    const video = findVideo(state.currentVideoId);
    if (!video) return;
    const i = state.subscriptions.indexOf(video.creator);
    if (i >= 0) state.subscriptions.splice(i, 1);
    else state.subscriptions.push(video.creator);
    saveState();
    updatePlayer(video);
    updateProfile();
  }

  function updateProfile() {
    $("profileName").textContent = state.profile.name;
    $("profileHandle").textContent = `${state.profile.handle} · ${state.subscriptions.length} subscriptions`;
    $("profileBio").textContent = state.profile.bio;
    $("profileAvatar").textContent = initials(state.profile.name);
    $("subscriberCount").textContent = state.subscriptions.length;
    renderVideos($("profileGrid"), state.videos.filter(v => v.creator === state.profile.name));
  }

  function showPage(page) {
    state.currentPage = page;
    $("homePage").classList.toggle("hidden", page !== "home");
    $("profilePage").classList.toggle("hidden", page !== "profile");
    $("genericPage").classList.toggle("hidden", page === "home" || page === "profile");
    document.querySelectorAll(".nav-link").forEach(b => b.classList.toggle("active", b.dataset.page === page));
    if (page === "profile") updateProfile();
    if (page !== "home" && page !== "profile") {
      const titles = {shorts:"Short videos",subscriptions:"Subscriptions",history:"Watch history",liked:"Liked videos",studio:"Creator Studio",earnings:"Earnings"};
      $("genericTitle").textContent = titles[page] || "Tubnexa";
      let list = [];
      let desc = "Your content will appear here.";
      if (page === "liked") { list = state.videos.filter(v => state.liked.includes(v.id)); desc = "Videos you have liked in this browser."; }
      if (page === "subscriptions") { list = state.videos.filter(v => state.subscriptions.includes(v.creator)); desc = "Videos from creators you subscribed to."; }
      if (page === "history") { list = state.history.map(findVideo).filter(Boolean); desc = "Videos opened during this session."; }
      if (page === "shorts") { list = state.videos.filter(v => v.short); desc = "Short videos will appear here when available."; }
      if (page === "studio") { list = state.videos.filter(v => v.creator === state.profile.name); desc = "Your creator workspace demo. Upload videos and manage your channel."; }
      if (page === "earnings") { desc = "Monetization is not active in this demo. Real creator earnings require a backend, verified ad system and payment integration."; }
      $("genericDescription").textContent = desc;
      renderVideos($("genericGrid"), list);
      $("genericEmpty").textContent = page === "earnings" ? "No earnings yet — monetization is not connected." : "Nothing to show here yet.";
      $("genericEmpty").classList.toggle("hidden", list.length > 0 || page === "earnings");
    }
    $("sidebar").classList.remove("open");
  }

  function setAuthMode(mode) {
    state.authMode = mode;
    document.querySelectorAll(".auth-tab").forEach(b => b.classList.toggle("active", b.dataset.auth === mode));
    $("authHeading").textContent = mode === "login" ? "Welcome back" : "Create your account";
    $("authSubmit").textContent = mode === "login" ? "Login (demo)" : "Create account (demo)";
    $("nameLabel").classList.toggle("hidden", mode === "login");
    $("authName").required = mode === "signup";
    $("authMessage").textContent = "";
  }

  function bindEvents() {
    $("menuBtn").addEventListener("click", () => $("sidebar").classList.toggle("open"));
    $("openUpload").addEventListener("click", () => openDialog("uploadDialog"));
    $("heroUpload").addEventListener("click", () => openDialog("uploadDialog"));
    $("mobileUpload").addEventListener("click", () => openDialog("uploadDialog"));
    $("openAuth").addEventListener("click", () => { setAuthMode("login"); openDialog("authDialog"); });
    $("openProfile").addEventListener("click", () => showPage("profile"));
    $("editProfile").addEventListener("click", () => {
      $("editName").value = state.profile.name;
      $("editBio").value = state.profile.bio;
      openDialog("editDialog");
    });
    document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closeDialog(b.dataset.close)));
    document.querySelectorAll(".nav-link,.mobile-nav [data-page]").forEach(b => b.addEventListener("click", () => showPage(b.dataset.page)));
    document.querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => {
      document.querySelectorAll(".chip").forEach(x => x.classList.remove("active"));
      b.classList.add("active");
      renderHome();
    }));
    $("searchForm").addEventListener("submit", e => { e.preventDefault(); showPage("home"); renderHome(); });
    $("searchInput").addEventListener("input", renderHome);
    $("clearSearch").addEventListener("click", () => {
      $("searchInput").value = "";
      document.querySelectorAll(".chip").forEach(x => x.classList.toggle("active", x.dataset.category === "All"));
      renderHome();
    });

    $("uploadForm").addEventListener("submit", e => {
      e.preventDefault();
      const file = $("uploadFile").files[0];
      const title = $("uploadTitle").value.trim();
      if (!file || !title) return;
      if (!file.type.startsWith("video/")) { $("uploadMessage").textContent = "Please choose a video file."; return; }
      const video = {
        id:"local-" + Date.now(), title, description:$("uploadDescription").value.trim(),
        category:$("uploadCategory").value, creator:state.profile.name,
        url:URL.createObjectURL(file), fileName:file.name, duration:"Video",
        views:0, likes:0, comments:[], sample:false, icon:"▶"
      };
      state.videos.unshift(video);
      renderHome();
      updateProfile();
      $("uploadForm").reset();
      $("uploadMessage").textContent = "";
      closeDialog("uploadDialog");
      showPage("home");
      showToast("Video added to this preview. It is not online yet.");
    });

    $("playerLike").addEventListener("click", () => toggleLike(state.currentVideoId));
    $("playerSubscribe").addEventListener("click", subscribeCurrent);
    $("playerShare").addEventListener("click", async () => {
      const v = findVideo(state.currentVideoId);
      if (!v) return;
      const data = {title:v.title, text:`Watch ${v.title} on Tubnexa`};
      try {
        if (navigator.share) await navigator.share(data);
        else if (navigator.clipboard) { await navigator.clipboard.writeText(data.text); showToast("Share text copied."); }
        else showToast("Sharing is not supported in this preview.");
      } catch (e) { if (e.name !== "AbortError") showToast("Could not share this video."); }
    });
    $("commentForm").addEventListener("submit", e => {
      e.preventDefault();
      const video = findVideo(state.currentVideoId);
      const text = $("commentInput").value.trim();
      if (!video || !text) return;
      video.comments = video.comments || [];
      video.comments.push({name:state.profile.name,text});
      $("commentInput").value = "";
      updatePlayer(video);
      renderHome();
    });

    document.querySelectorAll(".auth-tab").forEach(b => b.addEventListener("click", () => setAuthMode(b.dataset.auth)));
    $("authForm").addEventListener("submit", e => {
      e.preventDefault();
      const email = $("authEmail").value.trim();
      const password = $("authPassword").value;
      if (!email || password.length < 6) return;
      if (state.authMode === "signup") {
        const name = $("authName").value.trim();
        if (!name) return;
        state.profile.name = name;
        state.profile.handle = "@" + name.toLowerCase().replace(/[^a-z0-9]+/g,"").slice(0,20);
        updateProfile();
        saveState();
        $("authMessage").textContent = "Demo profile created on this device.";
      } else {
        $("authMessage").textContent = "Demo login accepted in this preview only. No real account was authenticated.";
      }
      showToast("Demo account action complete.");
      setTimeout(() => closeDialog("authDialog"), 900);
    });

    $("editForm").addEventListener("submit", e => {
      e.preventDefault();
      state.profile.name = $("editName").value.trim() || "Tubnexa Creator";
      state.profile.bio = $("editBio").value.trim();
      state.profile.handle = "@" + state.profile.name.toLowerCase().replace(/[^a-z0-9]+/g,"").slice(0,20);
      saveState();
      updateProfile();
      closeDialog("editDialog");
      showToast("Profile updated on this device.");
    });

    ["uploadDialog","authDialog","playerDialog","editDialog"].forEach(id => {
      $(id).addEventListener("click", e => { if (e.target === $(id)) closeDialog(id); });
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") $("sidebar").classList.remove("open");
    });
  }

  loadState();
  bindEvents();
  renderHome();
  updateProfile();
  console.log("Tubnexa frontend demo ready.");
})();
