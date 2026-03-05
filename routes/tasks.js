import express from 'express';
import Task from '../models/Task.js';
import Board from '../models/Board.js';
import auth from '../middleware/auth.js';

const router = express.Router();

// @route   GET /api/tasks/:boardId
// @desc    Get all tasks for a board
// @access  Private
router.get('/:boardId', auth, async (req, res) => {
  try {
    const board = await Board.findById(req.params.boardId);
    
    if (!board) {
      return res.status(404).json({ message: 'Board not found' });
    }

    const hasAccess = board.owner.toString() === req.user._id.toString() ||
                      board.members.some(member => member.toString() === req.user._id.toString());

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const tasks = await Task.find({ board: req.params.boardId })
      .populate('assignedTo', 'name email')
      .sort({ order: 1 });

    res.json(tasks);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/tasks
// @desc    Create new task
// @access  Private
router.post('/', auth, async (req, res) => {
  try {
    const { title, description, board, assignedTo } = req.body;

    const boardDoc = await Board.findById(board);
    
    if (!boardDoc) {
      return res.status(404).json({ message: 'Board not found' });
    }

    const hasAccess = boardDoc.owner.toString() === req.user._id.toString() ||
                      boardDoc.members.some(member => member.toString() === req.user._id.toString());

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const lastTask = await Task.findOne({ board, status: 'todo' })
      .sort({ order: -1 });
    
    const order = lastTask ? lastTask.order + 1 : 0;

    const task = new Task({
      title,
      description,
      board,
      assignedTo,
      status: 'todo',
      order
    });

    await task.save();

    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name email');

    res.status(201).json(populatedTask);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/tasks/:id
// @desc    Update task
// @access  Private
router.put('/:id', auth, async (req, res) => {
  try {
    const { title, description, assignedTo } = req.body;

    let task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const board = await Board.findById(task.board);
    const hasAccess = board.owner.toString() === req.user._id.toString() ||
                      board.members.some(member => member.toString() === req.user._id.toString());

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    task.title = title || task.title;
    task.description = description !== undefined ? description : task.description;
    task.assignedTo = assignedTo !== undefined ? assignedTo : task.assignedTo;

    await task.save();

    task = await Task.findById(task._id)
      .populate('assignedTo', 'name email');

    res.json(task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/tasks/:id/move
// @desc    Move task to different status/order
// @access  Private
router.put('/:id/move', auth, async (req, res) => {
  try {
    const { status, order } = req.body;

    let task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const board = await Board.findById(task.board);
    const hasAccess = board.owner.toString() === req.user._id.toString() ||
                      board.members.some(member => member.toString() === req.user._id.toString());

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    task.status = status || task.status;
    task.order = order !== undefined ? order : task.order;

    await task.save();

    const io = req.app.get('io');
    io.to(task.board.toString()).emit('task-moved', task);

    res.json(task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/tasks/:id
// @desc    Delete task
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const board = await Board.findById(task.board);
    const hasAccess = board.owner.toString() === req.user._id.toString() ||
                      board.members.some(member => member.toString() === req.user._id.toString());

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await task.deleteOne();

    res.json({ message: 'Task deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;