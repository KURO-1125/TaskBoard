import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import projectReducer from './slices/projectSlice';
import taskReducer from './slices/taskSlice';
import automationReducer from './slices/automationSlice';
import notificationReducer from './slices/notificationSlice';
import searchReducer from './slices/searchSlice';
import analyticsReducer from './slices/analyticsSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    projects: projectReducer,
    tasks: taskReducer,
    automations: automationReducer,
    notifications: notificationReducer,
    search: searchReducer,
    analytics: analyticsReducer
  }
});

export default store;
