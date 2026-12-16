// Central registry for the Socket.IO instance so controllers can emit
// without circular imports.

let io = null;

const init = (instance) => { io = instance; };

const emitToProject = (projectId, event, payload) => {
  if (io && projectId) io.to(String(projectId)).emit(event, payload);
};

const emitToUser = (userId, event, payload) => {
  if (io && userId) io.to(`user:${userId}`).emit(event, payload);
};

module.exports = { init, emitToProject, emitToUser };
