import express from 'express';
import { db } from '../db.mjs';
import { optionalAuth, requireAuth, requireAdminSession } from '../auth.mjs';
import { clipText, isSafeMediaUrl } from '../security.mjs';
import { enforceTextSafety } from '../moderation.mjs';

const router = express.Router();

router.get('/', optionalAuth, (req, res) => {
  const { category, q } = req.query;
  const where = ['published = 1'];
  const params = [];
  if (category && category !== 'all') {
    where.push('category = ?');
    params.push(String(category));
  }
  if (q && String(q).trim()) {
    const like = `%${String(q).trim().slice(0, 80).toLowerCase().replace(/[\\%_]/g, ' ')}%`;
    where.push('(LOWER(title_en) LIKE ? OR LOWER(title_pl) LIKE ? OR LOWER(excerpt_en) LIKE ? OR LOWER(excerpt_pl) LIKE ? OR LOWER(district) LIKE ? OR LOWER(category) LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  const rows = db.prepare(`SELECT * FROM articles WHERE ${where.join(' AND ')} ORDER BY featured DESC, created_at DESC`).all(...params);
  let votedIds = new Set();
  if (req.user) {
    const votes = db.prepare("SELECT target_id FROM votes WHERE user_id = ? AND target_type = 'article'").all(req.user.id);
    for (const v of votes) votedIds.add(v.target_id);
  }
  res.json({ articles: rows.map((a) => ({ ...a, voted: votedIds.has(a.id) })) });
});

router.get('/:slug', optionalAuth, (req, res) => {
  const article = db.prepare('SELECT * FROM articles WHERE slug = ? AND published = 1').get(req.params.slug);
  if (!article) return res.status(404).json({ error: 'Article not found.' });

  const comments = db.prepare(`
    SELECT c.*, u.name AS author_name, u.avatar_url AS author_avatar,
           CASE WHEN u.location_shared = 1 THEN u.current_district ELSE 'Warsaw' END AS author_district
    FROM article_comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.article_id = ?
    ORDER BY c.created_at DESC
  `).all(article.id);

  const voted = req.user
    ? Boolean(db.prepare("SELECT 1 FROM votes WHERE user_id = ? AND target_type = 'article' AND target_id = ?").get(req.user.id, article.id))
    : false;

  res.json({ article: { ...article, voted }, comments });
});

router.post('/:slug/comments', requireAuth, (req, res) => {
  const article = db.prepare('SELECT * FROM articles WHERE slug = ? AND published = 1').get(req.params.slug);
  if (!article) return res.status(404).json({ error: 'Article not found.' });
  const content = clipText(req.body?.content || '', 1500);
  if (!content) return res.status(400).json({ error: 'Comment content required.' });
  const safeCheck = enforceTextSafety(req, { content }, { actionType: 'journal_comment', checkPhone: true });
  if (!safeCheck.ok) {
    return res.status(safeCheck.status).json({ error: safeCheck.error, code: safeCheck.code });
  }

  const info = db.prepare('INSERT INTO article_comments (article_id, user_id, content) VALUES (?, ?, ?)').run(
    article.id,
    req.user.id,
    content
  );
  const created = db.prepare(`
    SELECT c.*, u.name AS author_name, u.avatar_url AS author_avatar,
           CASE WHEN u.location_shared = 1 THEN u.current_district ELSE 'Warsaw' END AS author_district
    FROM article_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?
  `).get(info.lastInsertRowid);
  res.status(201).json({ comment: created });
});

router.post('/', requireAdminSession, (req, res) => {
  const b = req.body || {};
  const title_en = clipText(b.title_en || '', 180);
  if (!title_en) {
    return res.status(400).json({ error: 'Article title (EN) is required.' });
  }
  const coverImage = b.cover_image || '/media/journal/mokotow-student-guide-pole-mokotowskie.jpg';
  if (!isSafeMediaUrl(coverImage)) {
    return res.status(400).json({ error: 'Invalid cover image URL.' });
  }
  let slug = String(b.slug || title_en || `guide-${Date.now()}`).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || `guide-${Date.now()}`;
  const slugConflict = db.prepare('SELECT id FROM articles WHERE slug = ?').get(slug);
  if (slugConflict) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const info = db.prepare(`
    INSERT INTO articles (slug, title_en, title_pl, excerpt_en, excerpt_pl, body_en, body_pl, category, district, cover_image, author_name, read_minutes, featured, published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug,
    title_en,
    clipText(b.title_pl || title_en || 'Nowy poradnik', 180),
    clipText(b.excerpt_en || '', 500),
    clipText(b.excerpt_pl || '', 500),
    clipText(b.body_en || '', 12000),
    clipText(b.body_pl || '', 12000),
    clipText(b.category || 'Districts', 60),
    clipText(b.district || 'Śródmieście', 60),
    coverImage,
    clipText(b.author_name || req.admin.name, 80),
    Math.min(60, Math.max(1, Math.round(Number(b.read_minutes) || 5))),
    b.featured ? 1 : 0,
    b.published !== false ? 1 : 0
  );
  res.status(201).json({ article: db.prepare('SELECT * FROM articles WHERE id = ?').get(info.lastInsertRowid) });
});

export default router;
