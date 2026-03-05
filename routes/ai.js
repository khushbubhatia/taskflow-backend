import express from 'express';
import Board from '../models/Board.js';
import Task from '../models/Task.js';
import auth from '../middleware/auth.js';

const router = express.Router();

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

router.post('/suggest', auth, async (req, res) => {
  try {
    const { boardId } = req.body;

    if (!boardId) {
      return res.status(400).json({ message: 'Board ID is required' });
    }

    const board = await Board.findById(boardId);
    
    if (!board) {
      return res.status(404).json({ message: 'Board not found' });
    }

    const hasAccess = board.owner.toString() === req.user._id.toString() ||
                      board.members.some(member => member.toString() === req.user._id.toString());

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const tasks = await Task.find({ board: boardId });

    const tasksByStatus = {
      todo: tasks.filter(t => t.status === 'todo'),
      inprogress: tasks.filter(t => t.status === 'inprogress'),
      done: tasks.filter(t => t.status === 'done')
    };

    const context = `
Board: ${board.title}
${board.description ? `Description: ${board.description}` : ''}

PROJECT CONTEXT:
${board.context || 'No context provided'}

Current Tasks:

To Do (${tasksByStatus.todo.length}):
${tasksByStatus.todo.map(t => `- ${t.title}`).join('\n') || '(none)'}

In Progress (${tasksByStatus.inprogress.length}):
${tasksByStatus.inprogress.map(t => `- ${t.title}`).join('\n') || '(none)'}

Done (${tasksByStatus.done.length}):
${tasksByStatus.done.map(t => `- ${t.title}`).join('\n') || '(none)'}
`;

    const GROQ_API_KEY = process.env.GROQ_API_KEY;

    if (!GROQ_API_KEY) {
      console.error('GROQ_API_KEY not found in environment');
      return res.status(500).json({ message: 'AI service not configured' });
    }

    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content: 'You are a helpful project management assistant. Suggest the next logical task based on the current project state. Be specific and actionable. Return ONLY the task title, nothing else.'
          },
          {
            role: 'user',
            content: `${context}\n\nWhat should be the next task? Suggest ONE specific, actionable task title (max 10 words).`
          }
        ],
        temperature: 0.7,
        max_tokens: 50
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Groq API Error:', errorData);
      throw new Error(`Groq API failed: ${JSON.stringify(errorData)}`);
    }

    const data = await response.json();
    const suggestion = data.choices[0].message.content.trim();

    res.json({ suggestion });
  } catch (error) {
    console.error('AI suggestion error:', error);
    res.status(500).json({ message: 'Failed to generate suggestion' });
  }
});

export default router;