import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { getSocket, disconnectSocket } from '../../utils/socket';
import { notificationReceived, fetchNotifications } from '../../store/slices/notificationSlice';

/**
 * Mounts once inside the authenticated Layout. Owns the socket
 * connection lifecycle and pushes server events into Redux.
 */
const RealtimeSync = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);

  useEffect(() => {
    if (!user) return undefined;

    dispatch(fetchNotifications());

    const socket = getSocket();

    const handleNotification = (notification) => {
      dispatch(notificationReceived(notification));
      if (notification && !notification.read) {
        toast.info(notification.message || 'New notification');
      }
    };

    socket.on('notification:new', handleNotification);

    return () => {
      socket.off('notification:new', handleNotification);
      disconnectSocket();
    };
  }, [dispatch, user]);

  return null;
};

export default RealtimeSync;
