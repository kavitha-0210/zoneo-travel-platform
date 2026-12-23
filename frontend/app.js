const API_BASE = 'http://localhost:5000/api';

let authMode = 'login';
let currentPostId = null;

const els = {
  homeBtn: document.getElementById('homeBtn'),
  authSection: document.getElementById('authSection'),
  authCard: document.getElementById('authCard'),
  loginTab: document.getElementById('loginTab'),
  registerTab: document.getElementById('registerTab'),
  authForm: document.getElementById('authForm'),
  nameField: document.getElementById('nameField'),
  nameInput: document.getElementById('nameInput'),
  emailInput: document.getElementById('emailInput'),
  passwordInput: document.getElementById('passwordInput'),
  authSubmitBtn: document.getElementById('authSubmitBtn'),
  statusBanner: document.getElementById('statusBanner'),
  postEditorCard: document.getElementById('postEditorCard'),
  editorTitle: document.getElementById('editorTitle'),
  postForm: document.getElementById('postForm'),
  editPostId: document.getElementById('editPostId'),
  postTitleInput: document.getElementById('postTitleInput'),
  postContentInput: document.getElementById('postContentInput'),
  postSubmitBtn: document.getElementById('postSubmitBtn'),
  cancelEditBtn: document.getElementById('cancelEditBtn'),
  feedView: document.getElementById('feedView'),
  postsList: document.getElementById('postsList'),
  refreshPostsBtn: document.getElementById('refreshPostsBtn'),
  detailView: document.getElementById('detailView'),
  backToFeedBtn: document.getElementById('backToFeedBtn'),
  singlePostCard: document.getElementById('singlePostCard'),
  commentForm: document.getElementById('commentForm'),
  commentInput: document.getElementById('commentInput'),
  commentLoginHint: document.getElementById('commentLoginHint'),
  commentsList: document.getElementById('commentsList')
};

function getToken() {
  return localStorage.getItem('blog_token');
}

function getUser() {
  const raw = localStorage.getItem('blog_user');
  return raw ? JSON.parse(raw) : null;
}

function setSession(token, user) {
  localStorage.setItem('blog_token', token);
  localStorage.setItem('blog_user', JSON.stringify(user));
  syncAuthUI();
}

function clearSession() {
  localStorage.removeItem('blog_token');
  localStorage.removeItem('blog_user');
  resetEditor();
  syncAuthUI();
}

function showStatus(msg, isError = false) {
  els.statusBanner.textContent = msg;
  els.statusBanner.className = isError ? 'banner error' : 'banner';
}

function clearStatus() {
  els.statusBanner.className = 'banner hidden';
  els.statusBanner.textContent = '';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function syncAuthUI() {
  const user = getUser();
  const token = getToken();
  const isLoggedIn = Boolean(user && token);

  if (isLoggedIn) {
    els.authSection.innerHTML = `
      <div class="row">
        <span class="muted">Hi, <strong>${escapeHtml(user.name)}</strong></span>
        <button id="logoutBtn" class="btn secondary small" type="button">Logout</button>
      </div>
    `;
    document.getElementById('logoutBtn').addEventListener('click', () => {
      clearSession();
      showStatus('Logged out.');
      loadPosts();
      if (currentPostId) openPostDetail(currentPostId);
    });
    els.authCard.classList.add('hidden');
    els.postEditorCard.classList.remove('hidden');
    els.commentForm.classList.remove('hidden');
    els.commentLoginHint.classList.add('hidden');
  } else {
    els.authSection.innerHTML = `<span class="muted">Not logged in</span>`;
    els.authCard.classList.remove('hidden');
    els.postEditorCard.classList.add('hidden');
    els.commentForm.classList.add('hidden');
    els.commentLoginHint.classList.remove('hidden');
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isRegister = mode === 'register';
  els.loginTab.classList.toggle('active', !isRegister);
  els.registerTab.classList.toggle('active', isRegister);
  els.nameField.classList.toggle('hidden', !isRegister);
  els.nameInput.required = isRegister;
  els.authSubmitBtn.textContent = isRegister ? 'Create Account' : 'Login';
  clearStatus();
}

els.loginTab.addEventListener('click', () => setAuthMode('login'));
els.registerTab.addEventListener('click', () => setAuthMode('register'));

els.authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearStatus();

  const endpoint = authMode === 'register' ? '/auth/register' : '/auth/login';
  const payload = {
    email: els.emailInput.value.trim(),
    password: els.passwordInput.value
  };
  if (authMode === 'register') {
    payload.name = els.nameInput.value.trim();
  }

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      return showStatus(data.message || 'Authentication failed', true);
    }

    setSession(data.token, data.user);
    els.authForm.reset();
    showStatus(`Welcome, ${data.user.name}!`);
    loadPosts();
    if (currentPostId) openPostDetail(currentPostId);
  } catch (err) {
    showStatus('Could not reach backend server.', true);
  }
});

function resetEditor() {
  els.editPostId.value = '';
  els.postTitleInput.value = '';
  els.postContentInput.value = '';
  els.editorTitle.textContent = 'Create a New Post';
  els.postSubmitBtn.textContent = 'Publish Post';
  els.cancelEditBtn.classList.add('hidden');
}

els.cancelEditBtn.addEventListener('click', resetEditor);

els.postForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearStatus();

  const token = getToken();
  if (!token) return showStatus('Please log in first.', true);

  const postId = els.editPostId.value;
  const body = {
    title: els.postTitleInput.value.trim(),
    content: els.postContentInput.value.trim()
  };

  try {
    const res = await fetch(postId ? `${API_BASE}/posts/${postId}` : `${API_BASE}/posts`, {
      method: postId ? 'PUT' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) {
      return showStatus(data.message || 'Failed to save post', true);
    }

    resetEditor();
    showStatus(postId ? 'Post updated!' : 'Post published!');
    loadPosts();
    if (currentPostId === postId) openPostDetail(postId);
  } catch (err) {
    showStatus('Network error while saving post.', true);
  }
});

async function loadPosts() {
  try {
    const res = await fetch(`${API_BASE}/posts`);
    const posts = await res.json();
    if (!res.ok) {
      els.postsList.innerHTML = `<div class="card muted">Failed to load posts.</div>`;
      return;
    }
    renderPostsFeed(posts);
  } catch (err) {
    els.postsList.innerHTML = `<div class="card muted">Backend server is not reachable.</div>`;
  }
}

function renderPostsFeed(posts) {
  const user = getUser();
  if (!posts.length) {
    els.postsList.innerHTML = `<div class="card muted">No posts yet. Be the first to write one!</div>`;
    return;
  }

  els.postsList.innerHTML = posts
    .map((post) => {
      const authorName = post.author?.name || 'Unknown';
      const authorId = post.author?._id || post.author;
      const isOwner = Boolean(user && authorId && user.id === authorId);
      const dateStr = new Date(post.createdAt).toLocaleDateString();
      const excerpt =
        post.content.length > 180 ? `${post.content.slice(0, 180)}...` : post.content;

      return `
        <article class="card post-card">
          <h3 data-open-id="${post._id}">${escapeHtml(post.title)}</h3>
          <p class="meta">By ${escapeHtml(authorName)} • ${dateStr} • ${post.commentCount ?? 0} comments</p>
          <p>${escapeHtml(excerpt)}</p>
          <div class="row" style="margin-top: 12px;">
            <button class="btn secondary small" data-open-id="${post._id}" type="button">Read & Comment</button>
            ${
              isOwner
                ? `<button class="btn secondary small" data-edit-id="${post._id}" type="button">Edit</button>
                   <button class="btn danger small" data-delete-id="${post._id}" type="button">Delete</button>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');

  els.postsList.querySelectorAll('[data-open-id]').forEach((btn) => {
    btn.addEventListener('click', () => openPostDetail(btn.getAttribute('data-open-id')));
  });

  els.postsList.querySelectorAll('[data-edit-id]').forEach((btn) => {
    btn.addEventListener('click', () => startEditPost(btn.getAttribute('data-edit-id')));
  });

  els.postsList.querySelectorAll('[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', () => deletePost(btn.getAttribute('data-delete-id')));
  });
}

async function startEditPost(postId) {
  try {
    const res = await fetch(`${API_BASE}/posts/${postId}`);
    const data = await res.json();
    if (!res.ok || !data.post) return showStatus('Could not load post for editing.', true);

    els.editPostId.value = data.post._id;
    els.postTitleInput.value = data.post.title;
    els.postContentInput.value = data.post.content;
    els.editorTitle.textContent = 'Edit Post';
    els.postSubmitBtn.textContent = 'Update Post';
    els.cancelEditBtn.classList.remove('hidden');
    els.postEditorCard.classList.remove('hidden');
    els.postEditorCard.scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    showStatus('Error loading post.', true);
  }
}

async function deletePost(postId) {
  const token = getToken();
  if (!token) return showStatus('Please log in first.', true);

  try {
    const res = await fetch(`${API_BASE}/posts/${postId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) return showStatus(data.message || 'Delete failed', true);

    showStatus('Post deleted.');
    if (currentPostId === postId) showFeedView();
    loadPosts();
  } catch (err) {
    showStatus('Error deleting post.', true);
  }
}

async function openPostDetail(postId) {
  currentPostId = postId;
  clearStatus();
  try {
    const res = await fetch(`${API_BASE}/posts/${postId}`);
    const data = await res.json();
    if (!res.ok || !data.post) {
      return showStatus(data.message || 'Post not found', true);
    }

    const user = getUser();
    const authorName = data.post.author?.name || 'Unknown';
    const authorId = data.post.author?._id || data.post.author;
    const isOwner = Boolean(user && authorId && user.id === authorId);
    const dateStr = new Date(data.post.createdAt).toLocaleString();

    els.singlePostCard.innerHTML = `
      <h2>${escapeHtml(data.post.title)}</h2>
      <p class="meta">By ${escapeHtml(authorName)} • ${dateStr}</p>
      <p style="white-space: pre-line;">${escapeHtml(data.post.content)}</p>
      ${
        isOwner
          ? `<div class="row" style="margin-top: 14px;">
               <button id="detailEditBtn" class="btn secondary small" type="button">Edit Post</button>
               <button id="detailDeleteBtn" class="btn danger small" type="button">Delete Post</button>
             </div>`
          : ''
      }
    `;

    if (isOwner) {
      document.getElementById('detailEditBtn').addEventListener('click', () => startEditPost(postId));
      document.getElementById('detailDeleteBtn').addEventListener('click', () => deletePost(postId));
    }

    renderComments(data.comments || []);
    els.feedView.classList.add('hidden');
    els.detailView.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    showStatus('Error loading post details.', true);
  }
}

function renderComments(comments) {
  const user = getUser();
  if (!comments.length) {
    els.commentsList.innerHTML = `<p class="muted">No comments yet.</p>`;
    return;
  }

  els.commentsList.innerHTML = comments
    .map((c) => {
      const cAuthor = c.author?.name || 'User';
      const cAuthorId = c.author?._id || c.author;
      const canDelete = Boolean(user && cAuthorId && user.id === cAuthorId);
      return `
        <div class="comment-item">
          <p class="meta"><strong>${escapeHtml(cAuthor)}</strong> • ${new Date(c.createdAt).toLocaleString()}</p>
          <p>${escapeHtml(c.body)}</p>
          ${
            canDelete
              ? `<button class="btn danger small" style="margin-top: 6px;" data-del-comment="${c._id}" type="button">Delete</button>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  els.commentsList.querySelectorAll('[data-del-comment]').forEach((btn) => {
    btn.addEventListener('click', () => deleteComment(btn.getAttribute('data-del-comment')));
  });
}

els.commentForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentPostId) return;
  const token = getToken();
  if (!token) return showStatus('Please log in to comment.', true);

  const bodyText = els.commentInput.value.trim();
  if (!bodyText) return;

  try {
    const res = await fetch(`${API_BASE}/posts/${currentPostId}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ body: bodyText })
    });
    const data = await res.json();
    if (!res.ok) return showStatus(data.message || 'Could not post comment', true);

    els.commentInput.value = '';
    openPostDetail(currentPostId);
    loadPosts();
  } catch (err) {
    showStatus('Error posting comment.', true);
  }
});

async function deleteComment(commentId) {
  const token = getToken();
  if (!token || !currentPostId) return;

  try {
    const res = await fetch(`${API_BASE}/posts/comments/${commentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) return showStatus(data.message || 'Could not delete comment', true);

    openPostDetail(currentPostId);
    loadPosts();
  } catch (err) {
    showStatus('Error deleting comment.', true);
  }
}

function showFeedView() {
  currentPostId = null;
  els.detailView.classList.add('hidden');
  els.feedView.classList.remove('hidden');
  loadPosts();
}

els.backToFeedBtn.addEventListener('click', showFeedView);
els.homeBtn.addEventListener('click', showFeedView);
els.refreshPostsBtn.addEventListener('click', loadPosts);

syncAuthUI();
loadPosts();
