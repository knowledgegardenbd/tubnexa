/* TUBNEXA - Supabase Connected MVP */
(() => {
  "use strict";

  const SUPABASE_URL = "https://fdiycpcfscdexdeisrgx.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nNCRRi78iqvlMdM8i0lAxQ_3_2XFdCX";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const $ = id => document.getElementById(id);

  let currentUser = null, authMode = "login", videos = [], currentCategory = "All";
  let activeVideo = null, likedVideoIds = new Set(), dislikedVideoIds = new Set();
  let subscribedChannelIds = new Set(), toastTimer = null;

  const showToast = msg => {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3500);
  };
  const open = id => $(id)?.showModal();
  const close = id => $(id)?.close();
  const setMessage = (id, msg) => { if ($(id)) $(id).textContent = msg; };
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
  const formatCount = n => Number(n || 0).toLocaleString();

  function setAuthMode(mode) {
    authMode = mode;
    document.querySelectorAll(".auth-tab").forEach(b => b.classList.toggle("active", b.dataset.auth === mode));
    $("authHeading").textContent = mode === "login" ? "Welcome back" : "Create your account";
    $("authSubmit").textContent = mode === "login" ? "Login" : "Create account";
    $("nameLabel").classList.toggle("hidden", mode !== "signup");
    setMessage("authMessage", "");
  }

  function updateAccountUI() {
    const name = currentUser?.profile_name || currentUser?.user_metadata?.full_name ||
      currentUser?.email?.split("@")[0] || "Tubnexa Creator";
    $("openAuth").textContent = currentUser ? "Logout" : "Login";
    $("profileName").textContent = name;
    $("profileEmail").textContent = currentUser?.email || "Not signed in";
    $("profileAvatar").textContent = name[0].toUpperCase();
    $("openProfile").textContent = name[0].toUpperCase();
  }

  async function loadProfile() {
    if (!currentUser) return;
    const { data, error } = await supabaseClient.from("profiles")
      .select("full_name,bio,username").eq("id", currentUser.id).maybeSingle();
    if (error) { console.warn("Profile:", error.message); return; }
    if (data) {
      currentUser.profile_name = data.full_name || data.username || currentUser.profile_name;
      $("profileName").textContent = currentUser.profile_name || "Tubnexa Creator";
      $("profileBio").textContent = data.bio || "Create. Share. Earn.";
      updateAccountUI();
    }
  }

  async function handleAuth(e) {
    e.preventDefault();
    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;
    $("authSubmit").disabled = true;
    setMessage("authMessage", "Please wait...");
    try {
      if (authMode === "signup") {
        const name = $("authName").value.trim();
        if (!name) throw new Error("Please enter your name.");
        const { data, error } = await supabaseClient.auth.signUp({
          email, password, options: { data: { full_name: name } }
        });
        if (error) throw error;
        if (data.session) {
          currentUser = data.user;
          await loadProfile();
          updateAccountUI();
          close("authDialog");
          showToast("Account created successfully.");
        } else {
          setMessage("authMessage", "Account created. Check your email, confirm it, then log in.");
        }
      } else {
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
        currentUser = data.user;
        await loadProfile();
        updateAccountUI();
        close("authDialog");
        await loadUserReactions();
        showToast("Logged in successfully.");
      }
    } catch (err) {
      setMessage("authMessage", err.message || "Authentication failed.");
    } finally {
      $("authSubmit").disabled = false;
    }
  }

  async function logout() {
    const { error } = await supabaseClient.auth.signOut();
    if (error) return showToast(error.message);
    currentUser = null;
    likedVideoIds.clear(); dislikedVideoIds.clear(); subscribedChannelIds.clear();
    updateAccountUI();
    showToast("Logged out.");
  }

  async function loadOnlineVideos() {
    const { data, error } = await supabaseClient.from("videos")
      .select("id,title,description,video_url,thumbnail_url,category,views,user_id,created_at")
      .order("created_at", { ascending: false });
    if (error) { showToast("Video loading failed: " + error.message); return; }

    const creatorIds = [...new Set((data || []).map(v => v.user_id).filter(Boolean))];
    const profileNames = {};
    if (creatorIds.length) {
      const { data: profiles, error: profileError } = await supabaseClient
        .from("profiles").select("id,full_name,username").in("id", creatorIds);
      if (!profileError) (profiles || []).forEach(p => {
        profileNames[p.id] = p.full_name || p.username || "Tubnexa Creator";
      });
    }
    videos = (data || []).map(v => ({
      id: v.id, title: v.title, description: v.description || "",
      category: v.category || "Education", creator: profileNames[v.user_id] || "Tubnexa Creator",
      url: v.video_url, thumbnailUrl: v.thumbnail_url || "", views: Number(v.views || 0), userId: v.user_id
    }));
    renderVideos();
    renderProfileVideos();
    renderStudio();
  }

  function createVideoCard(v) {
    const card = document.createElement("article");
    card.className = "video-card";
    card.innerHTML = `<div class="thumb">${v.thumbnailUrl ? `<img src="${escapeHTML(v.thumbnailUrl)}" alt="${escapeHTML(v.title)} thumbnail" loading="lazy">` : "▶"}</div>
      <div class="video-info"><b>${escapeHTML(v.title)}</b><p>${escapeHTML(v.creator)} · ${escapeHTML(v.category)}</p>
      <p>${formatCount(v.views)} views</p></div>`;
    card.addEventListener("click", () => openPlayer(v.id));
    return card;
  }

  function renderInto(id, list) {
    const el = $(id);
    if (!el) return;
    el.innerHTML = "";
    list.forEach(v => el.append(createVideoCard(v)));
  }

  function renderVideos() {
    const search = $("searchInput").value.trim().toLowerCase();
    const filtered = videos.filter(v =>
      (currentCategory === "All" || v.category === currentCategory) &&
      (`${v.title} ${v.creator} ${v.description}`).toLowerCase().includes(search)
    );
    renderInto("videoGrid", filtered);
    $("emptyState").classList.toggle("hidden", filtered.length > 0);
  }

  function renderProfileVideos() {
    if (!currentUser) { renderInto("profileGrid", []); return; }
    renderInto("profileGrid", videos.filter(v => v.userId === currentUser.id));
  }

  function renderStudio() {
    if (!currentUser) {
      renderInto("studioGrid", []);
      $("statVideos").textContent = "0";
      $("statViews").textContent = "0";
      $("statSubs").textContent = "0";
      return;
    }
    const mine = videos.filter(v => v.userId === currentUser.id);
    renderInto("studioGrid", mine);
    $("statVideos").textContent = formatCount(mine.length);
    $("statViews").textContent = formatCount(mine.reduce((sum, v) => sum + v.views, 0));
    supabaseClient.from("subscriptions").select("id", { count: "exact", head: true })
      .eq("channel_id", currentUser.id).then(({ count, error }) => {
        if (!error) $("statSubs").textContent = formatCount(count);
      });
  }

  async function openPlayer(videoId) {
    const v = videos.find(item => item.id === videoId);
    if (!v) return;
    activeVideo = v;
    $("playerVideo").src = v.url;
    $("playerTitle").textContent = v.title;
    $("playerCreator").textContent = v.creator;
    $("playerViews").textContent = `${formatCount(v.views)} views`;
    $("playerDescription").textContent = v.description;
    $("playerLikeCount").textContent = "…";
    $("playerSubscribe").classList.toggle("hidden", !currentUser || currentUser.id === v.userId);
    $("playerSubscribe").textContent = subscribedChannelIds.has(v.userId) ? "Subscribed" : "Subscribe";
    $("playerLike").textContent = likedVideoIds.has(v.id) ? "♥ Liked" : "♡ Like";
    $("playerDislike").textContent = dislikedVideoIds.has(v.id) ? "👎 Disliked" : "👎 Dislike";
    open("playerDialog");
    await Promise.all([loadVideoReactions(v.id), loadComments(v.id)]);
    // The database function is added by the supplied SQL migration.
    const { data, error } = await supabaseClient.rpc("increment_video_view", { video_id: v.id });
    if (!error) {
      v.views = Number(data ?? (v.views + 1));
      $("playerViews").textContent = `${formatCount(v.views)} views`;
      renderVideos();
      renderStudio();
    } else {
      console.warn("View count RPC:", error.message);
    }
  }

  async function loadVideoReactions(videoId) {
    const { count, error } = await supabaseClient.from("likes")
      .select("id", { count: "exact", head: true }).eq("video_id", videoId).eq("reaction", "like");
    $("playerLikeCount").textContent = error ? "0" : formatCount(count);
  }

  async function loadUserReactions() {
    if (!currentUser) return;
    const [likes, subs] = await Promise.all([
      supabaseClient.from("likes").select("video_id,reaction").eq("user_id", currentUser.id),
      supabaseClient.from("subscriptions").select("channel_id").eq("subscriber_id", currentUser.id)
    ]);
    likedVideoIds.clear(); dislikedVideoIds.clear(); subscribedChannelIds.clear();
    (likes.data || []).forEach(x => (x.reaction === "dislike" ? dislikedVideoIds : likedVideoIds).add(x.video_id));
    (subs.data || []).forEach(x => subscribedChannelIds.add(x.channel_id));
  }

  async function setReaction(reaction) {
    if (!currentUser) { showToast("Please log in first."); return; }
    if (!activeVideo) return;
    const existing = likedVideoIds.has(activeVideo.id) || dislikedVideoIds.has(activeVideo.id);
    const wasSame = reaction === "like" ? likedVideoIds.has(activeVideo.id) : dislikedVideoIds.has(activeVideo.id);
    try {
      if (existing) {
        const { error } = await supabaseClient.from("likes").delete()
          .eq("user_id", currentUser.id).eq("video_id", activeVideo.id);
        if (error) throw error;
      }
      if (!wasSame) {
        const { error } = await supabaseClient.from("likes").insert({
          user_id: currentUser.id, video_id: activeVideo.id, reaction
        });
        if (error) throw error;
      }
      likedVideoIds.delete(activeVideo.id); dislikedVideoIds.delete(activeVideo.id);
      if (!wasSame) (reaction === "like" ? likedVideoIds : dislikedVideoIds).add(activeVideo.id);
      $("playerLike").textContent = likedVideoIds.has(activeVideo.id) ? "♥ Liked" : "♡ Like";
      $("playerDislike").textContent = dislikedVideoIds.has(activeVideo.id) ? "👎 Disliked" : "👎 Dislike";
      await loadVideoReactions(activeVideo.id);
    } catch (err) { showToast("Reaction failed: " + err.message); }
  }

  async function toggleSubscribe() {
    if (!currentUser) { showToast("Please log in first."); return; }
    if (!activeVideo || activeVideo.userId === currentUser.id) return;
    const channelId = activeVideo.userId;
    try {
      if (subscribedChannelIds.has(channelId)) {
        const { error } = await supabaseClient.from("subscriptions").delete()
          .eq("subscriber_id", currentUser.id).eq("channel_id", channelId);
        if (error) throw error;
        subscribedChannelIds.delete(channelId);
      } else {
        const { error } = await supabaseClient.from("subscriptions").insert({
          subscriber_id: currentUser.id, channel_id: channelId
        });
        if (error) throw error;
        subscribedChannelIds.add(channelId);
      }
      $("playerSubscribe").textContent = subscribedChannelIds.has(channelId) ? "Subscribed" : "Subscribe";
      showToast(subscribedChannelIds.has(channelId) ? "Subscribed." : "Unsubscribed.");
      renderStudio();
    } catch (err) { showToast("Subscribe failed: " + err.message); }
  }

  async function loadComments(videoId) {
    const list = $("commentList");
    list.innerHTML = "<p class='notice'>Loading comments...</p>";
    const { data, error } = await supabaseClient.from("comments")
      .select("id,user_id,comment_text,created_at,parent_id").eq("video_id", videoId)
      .order("created_at", { ascending: false }).limit(100);
    if (error) { list.textContent = "Could not load comments: " + error.message; return; }
    const ids = [...new Set((data || []).map(c => c.user_id))];
    let names = {};
    if (ids.length) {
      const { data: profiles } = await supabaseClient.from("profiles").select("id,full_name,username").in("id", ids);
      (profiles || []).forEach(p => names[p.id] = p.full_name || p.username || "Tubnexa user");
    }
    list.innerHTML = "";
    if (!data?.length) { list.innerHTML = "<p class='notice'>No comments yet. Be the first to comment.</p>"; return; }
    data.filter(c => !c.parent_id).forEach(c => {
      const item = document.createElement("div");
      item.className = "comment-item";
      const strong = document.createElement("strong");
      strong.textContent = names[c.user_id] || "Tubnexa user";
      const p = document.createElement("p");
      p.textContent = c.comment_text;
      item.append(strong, p);
      list.append(item);
    });
  }

  $("commentForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!currentUser) { showToast("Please log in to comment."); return; }
    if (!activeVideo) return;
    const input = $("commentInput");
    const comment_text = input.value.trim();
    if (!comment_text) return;
    const { error } = await supabaseClient.from("comments").insert({
      user_id: currentUser.id, video_id: activeVideo.id, comment_text
    });
    if (error) { showToast("Comment failed: " + error.message); return; }
    input.value = "";
    await loadComments(activeVideo.id);
  });

  // Capture a frame from the selected local video for an automatic thumbnail.
  async function makeVideoThumbnail(videoFile) {
    const objectUrl = URL.createObjectURL(videoFile);
    try {
      const video = document.createElement("video");
      video.muted = true;
      video.preload = "metadata";
      video.src = objectUrl;
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error("ভিডিও থেকে Thumbnail তৈরি করা যায়নি।"));
      });
      const targetTime = Number.isFinite(video.duration) && video.duration > 1
        ? Math.min(1, video.duration / 2) : 0;
      if (targetTime > 0) {
        await new Promise((resolve, reject) => {
          video.onseeked = resolve;
          video.onerror = () => reject(new Error("ভিডিওর Thumbnail frame পড়া যায়নি।"));
          video.currentTime = targetTime;
        });
      }
      const canvas = document.createElement("canvas");
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 360;
      const scale = Math.min(1, 1280 / width);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const context = canvas.getContext("2d");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82));
      if (!blob) throw new Error("Thumbnail image তৈরি করা যায়নি।");
      return new File([blob], `thumbnail-${Date.now()}.jpg`, { type: "image/jpeg" });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  $("uploadForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!currentUser) { showToast("Please login first."); return; }
    const file = $("uploadFile").files[0];
    const chosenThumbnail = $("uploadThumbnail").files[0];
    const title = $("uploadTitle").value.trim();
    if (!file || !title) { showToast("Select a video and enter a title."); return; }
    const validType = ["video/mp4", "video/webm"].includes(file.type) || /\.(mp4|webm)$/i.test(file.name);
    if (!validType) { showToast("Only MP4 and WebM videos are allowed."); return; }
    if (file.size > 50 * 1024 * 1024) { showToast("Video must be under 50 MB."); return; }
    if (chosenThumbnail && !["image/jpeg", "image/png", "image/webp"].includes(chosenThumbnail.type)) {
      showToast("Thumbnail must be JPG, PNG or WebP."); return;
    }
    if (chosenThumbnail && chosenThumbnail.size > 5 * 1024 * 1024) {
      showToast("Thumbnail must be under 5 MB."); return;
    }

    const button = $("uploadSubmit");
    button.disabled = true;
    let videoPath = null, thumbnailPath = null;
    try {
      setMessage("uploadMessage", "ভিডিও আপলোড হচ্ছে...");
      const stamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      videoPath = `${currentUser.id}/${stamp}-${safeName}`;
      const { error: videoError } = await supabaseClient.storage.from("tubnexa-videos")
        .upload(videoPath, file, { cacheControl: "3600", upsert: false, contentType: file.type || "video/mp4" });
      if (videoError) throw videoError;

      setMessage("uploadMessage", chosenThumbnail ? "আপনার Thumbnail আপলোড হচ্ছে..." : "ভিডিও থেকে স্বয়ংক্রিয় Thumbnail তৈরি হচ্ছে...");
      const thumbnailFile = chosenThumbnail || await makeVideoThumbnail(file);
      const extension = chosenThumbnail
        ? (chosenThumbnail.type === "image/png" ? "png" : chosenThumbnail.type === "image/webp" ? "webp" : "jpg")
        : "jpg";
      thumbnailPath = `${currentUser.id}/thumbnails/${stamp}-thumbnail.${extension}`;
      const { error: thumbError } = await supabaseClient.storage.from("tubnexa-videos")
        .upload(thumbnailPath, thumbnailFile, { cacheControl: "31536000", upsert: false, contentType: thumbnailFile.type });
      if (thumbError) throw thumbError;
      const { data: videoPublic } = supabaseClient.storage.from("tubnexa-videos").getPublicUrl(videoPath);
      const { data: thumbPublic } = supabaseClient.storage.from("tubnexa-videos").getPublicUrl(thumbnailPath);

      setMessage("uploadMessage", "ভিডিও ও Thumbnail সংরক্ষণ হচ্ছে...");
      const { error: dbError } = await supabaseClient.from("videos").insert({
        user_id: currentUser.id, title,
        description: $("uploadDescription").value.trim(),
        video_url: videoPublic.publicUrl,
        thumbnail_url: thumbPublic.publicUrl,
        category: $("uploadCategory").value, views: 0
      });
      if (dbError) throw dbError;
      await loadOnlineVideos();
      close("uploadDialog");
      e.target.reset();
      setMessage("uploadMessage", "");
      showToast(chosenThumbnail ? "Video and your Thumbnail uploaded!" : "Video uploaded with automatic Thumbnail!");
    } catch (err) {
      if (videoPath) await supabaseClient.storage.from("tubnexa-videos").remove([videoPath]);
      if (thumbnailPath) await supabaseClient.storage.from("tubnexa-videos").remove([thumbnailPath]);
      setMessage("uploadMessage", "Upload failed: " + (err.message || err));
    } finally { button.disabled = false; }
  });

  $("forgotPassword").addEventListener("click", async () => {
    const email = $("authEmail").value.trim();
    if (!email) { showToast("আগে আপনার ইমেইল লিখুন"); return; }
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    showToast(error ? error.message : "পাসওয়ার্ড পরিবর্তনের লিংক ইমেইলে পাঠানো হয়েছে");
  });

  function goPage(page) {
    const pages = { home: "homePage", profile: "profilePage", studio: "studioPage", earnings: "earningsPage" };
    Object.entries(pages).forEach(([key, id]) => $(id).classList.toggle("hidden", key !== page));
    document.querySelectorAll("[data-page]").forEach(b => b.classList.toggle("active", b.dataset.page === page));
    $("sidebar").classList.remove("show");
    if (page === "studio") renderStudio();
    if (page === "profile") renderProfileVideos();
    if (!pages[page]) showToast(page === "liked" ? "Liked videos are being prepared." :
      page === "subscriptions" ? "Subscription feed is being prepared." : "Short videos are coming soon.");
  }

  document.querySelectorAll("[data-auth]").forEach(b => b.addEventListener("click", () => setAuthMode(b.dataset.auth)));
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => close(b.dataset.close)));
  document.querySelectorAll("[data-page]").forEach(b => b.addEventListener("click", () => goPage(b.dataset.page)));
  $("openAuth").addEventListener("click", () => currentUser ? logout() : (setAuthMode("login"), open("authDialog")));
  $("openUpload").addEventListener("click", () => {
    if (!currentUser) { setAuthMode("login"); open("authDialog"); showToast("Please log in before uploading."); }
    else open("uploadDialog");
  });
  $("heroUpload").addEventListener("click", () => $("openUpload").click());
  $("mobileUpload").addEventListener("click", () => $("openUpload").click());
  $("studioUpload").addEventListener("click", () => $("openUpload").click());
  $("brandHome").addEventListener("click", e => { e.preventDefault(); goPage("home"); });
  $("openProfile").addEventListener("click", () => goPage("profile"));
  $("editProfile").addEventListener("click", () => {
    if (!currentUser) { showToast("Please log in first."); return; }
    $("editName").value = $("profileName").textContent;
    $("editBio").value = $("profileBio").textContent;
    open("editDialog");
  });
  $("editForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!currentUser) return;
    const full_name = $("editName").value.trim(), bio = $("editBio").value.trim();
    const { error } = await supabaseClient.from("profiles").update({ full_name, bio }).eq("id", currentUser.id);
    if (error) { setMessage("editMessage", error.message); return; }
    currentUser.profile_name = full_name;
    $("profileName").textContent = full_name; $("profileBio").textContent = bio;
    updateAccountUI(); close("editDialog"); showToast("Profile updated.");
  });
  $("profileSubscribe").addEventListener("click", () => showToast("Open a creator video to subscribe to that channel."));
  $("authForm").addEventListener("submit", handleAuth);
  $("searchForm").addEventListener("submit", e => { e.preventDefault(); renderVideos(); });
  $("searchInput").addEventListener("input", renderVideos);
  $("clearSearch").addEventListener("click", () => {
    $("searchInput").value = ""; currentCategory = "All";
    document.querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c.dataset.category === "All"));
    renderVideos();
  });
  document.querySelectorAll(".chip").forEach(c => c.addEventListener("click", () => {
    currentCategory = c.dataset.category;
    document.querySelectorAll(".chip").forEach(x => x.classList.toggle("active", x === c));
    renderVideos();
  }));
  $("menuBtn").addEventListener("click", () => $("sidebar").classList.toggle("show"));
  $("playerLike").addEventListener("click", () => setReaction("like"));
  $("playerDislike").addEventListener("click", () => setReaction("dislike"));
  $("playerSubscribe").addEventListener("click", toggleSubscribe);
  $("playerShare").addEventListener("click", async () => {
    if (!activeVideo) return;
    const shareData = { title: activeVideo.title, text: activeVideo.description, url: window.location.href };
    try {
      if (navigator.share) await navigator.share(shareData);
      else { await navigator.clipboard.writeText(window.location.href); showToast("Link copied."); }
    } catch (err) { if (err.name !== "AbortError") showToast("Could not share this video."); }
  });
  $("playerDialog").addEventListener("close", () => {
    $("playerVideo").pause(); $("playerVideo").removeAttribute("src"); $("playerVideo").load();
    activeVideo = null;
  });

  async function init() {
    if (!window.supabase) { showToast("Supabase library did not load. Check your internet connection."); return; }
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) { showToast(error.message); return; }
    currentUser = data.session?.user || null;
    updateAccountUI();
    if (currentUser) { await loadProfile(); await loadUserReactions(); }
    await loadOnlineVideos();

    supabaseClient.auth.onAuthStateChange((event, session) => {
      currentUser = session?.user || null;
      updateAccountUI();
      setTimeout(async () => {
        if (currentUser) { await loadProfile(); await loadUserReactions(); }
        else { likedVideoIds.clear(); dislikedVideoIds.clear(); subscribedChannelIds.clear(); }
      }, 0);
      if (event === "SIGNED_OUT") showToast("Logged out.");
      if (event === "PASSWORD_RECOVERY") {
        setTimeout(async () => {
          const newPassword = prompt("Enter your new password (minimum 6 characters):");
          if (!newPassword || newPassword.length < 6) { alert("Password must be at least 6 characters."); return; }
          const { error: updateError } = await supabaseClient.auth.updateUser({ password: newPassword });
          alert(updateError ? "Error: " + updateError.message : "Password changed successfully!");
        }, 0);
      }
    });
  }
  // PWA installation support (works after the site is hosted on HTTPS).
  let deferredInstallPrompt = null;
  const installButton = $("installApp");
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installButton) installButton.classList.remove("hidden");
  });
  if (installButton) installButton.addEventListener("click", async () => {
    if (!deferredInstallPrompt) {
      showToast("Chrome menu থেকে Add to Home screen নির্বাচন করুন।");
      return;
    }
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installButton.classList.add("hidden");
  });
  window.addEventListener("appinstalled", () => {
    if (installButton) installButton.classList.add("hidden");
    showToast("Tubnexa installed successfully.");
  });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(err => console.warn("Service worker:", err)));
  }

  init();
})();