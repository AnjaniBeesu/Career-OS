
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { aiConversations, aiMessages } from '../../db/schema.ts';


import { AuthRequest, requireAuth } from '../../middleware/auth.ts';
import { runCareerAgentChat } from '../ai.ts';


import { aiUsageLimit, formatAiRouteError } from './routeUtils.ts';

export function registerAgentRoutes(apiRouter: Router) {
  // ========================
  // MODULE 08 — AI CAREER AGENT
  // ========================
  apiRouter.get('/agent/conversations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(aiConversations)
        .where(eq(aiConversations.userId, req.dbUser!.id))
        .orderBy(desc(aiConversations.updatedAt));
      res.json(rows);
    } catch {
      res.status(500).json({ error: 'Failed to load conversations.' });
    }
  });
  
  apiRouter.post('/agent/conversations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inserted = await db
        .insert(aiConversations)
        .values({
          userId: req.dbUser!.id,
          title: String(req.body?.title || 'New Career Strategy Session'),
        })
        .returning();
      res.status(201).json(inserted[0]);
    } catch {
      res.status(500).json({ error: 'Failed to create conversation.' });
    }
  });
  
  apiRouter.get('/agent/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
    try {
      const convId = Number(req.params.id);
      const rows = await db
        .select()
        .from(aiMessages)
        .where(and(eq(aiMessages.conversationId, convId), eq(aiMessages.userId, req.dbUser!.id)))
        .orderBy(aiMessages.createdAt);
      res.json(rows);
    } catch {
      res.status(500).json({ error: 'Failed to load messages.' });
    }
  });
  
  apiRouter.post('/agent/chat', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      let { conversationId } = req.body || {};
      const { message, attachment } = req.body || {};
      if (process.env.NODE_ENV !== 'production' && process.env.E2E_TEST_MODE === 'true') {
        if (!message || !String(message).trim()) return res.status(400).json({ error: 'Message is required.' });
        if (!conversationId) {
          const created = await db.insert(aiConversations).values({ userId, title: String(message).slice(0, 48) }).returning({ id: aiConversations.id });
          conversationId = created[0].id;
        }
        return res.json({
          conversationId: Number(conversationId),
          message: { role: 'assistant', content: 'E2E mock response: your career plan is ready.' },
          actionsExecuted: [],
        });
      }
      if (!message || !String(message).trim()) {
        return res.status(400).json({ error: 'Message is required.' });
      }
  
      if (!conversationId) {
        const conv = await db
          .insert(aiConversations)
          .values({
            userId,
            title: String(message).slice(0, 48),
          })
          .returning();
        conversationId = conv[0].id;
      }
  
      const history = await db
        .select()
        .from(aiMessages)
        .where(and(eq(aiMessages.conversationId, Number(conversationId)), eq(aiMessages.userId, userId)))
        .orderBy(aiMessages.createdAt);
  
      const result = await runCareerAgentChat(
        userId,
        history.map((h) => ({ role: h.role, content: h.content })),
        String(message).trim(),
        attachment
      );
  
      await db.insert(aiMessages).values({
        conversationId: Number(conversationId),
        userId,
        role: 'user',
        content: String(message).trim(),
      });
  
      const savedAssistant = await db
        .insert(aiMessages)
        .values({
          conversationId: Number(conversationId),
          userId,
          role: 'assistant',
          content: result.reply,
          actionsExecuted: result.actionsExecuted,
        })
        .returning();
  
      await db
        .update(aiConversations)
        .set({ updatedAt: new Date() })
        .where(eq(aiConversations.id, Number(conversationId)));
  
      res.json({
        conversationId: Number(conversationId),
        message: savedAssistant[0],
        actionsExecuted: result.actionsExecuted,
      });
    } catch (error) {
      console.error('Agent chat error:', error);
      const errInfo = formatAiRouteError(error, 'Career AI Agent encountered an error processing your request.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
}
