import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../utils/axios';

export const fetchAutomations = createAsyncThunk(
  'automations/fetchAutomations',
  async (projectId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(`/projects/${projectId}/automations`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { message: error.message });
    }
  }
);

export const createAutomation = createAsyncThunk(
  'automations/createAutomation',
  async ({ projectId, automationData }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(`/projects/${projectId}/automations`, automationData);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { message: error.message });
    }
  }
);

export const updateAutomation = createAsyncThunk(
  'automations/updateAutomation',
  async ({ automationId, automationData }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.put(`/automations/${automationId}`, automationData);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { message: error.message });
    }
  }
);

export const deleteAutomation = createAsyncThunk(
  'automations/deleteAutomation',
  async (automationId, { rejectWithValue }) => {
    try {
      await axiosInstance.delete(`/automations/${automationId}`);
      return automationId;
    } catch (error) {
      return rejectWithValue(error.response?.data || { message: error.message });
    }
  }
);

const initialState = {
  automations: [],
  currentAutomation: null,
  loading: false,
  error: null
};

const automationSlice = createSlice({
  name: 'automations',
  initialState,
  reducers: {
    setCurrentAutomation: (state, action) => { state.currentAutomation = action.payload; },
    clearError: (state) => { state.error = null; },
    // Used by the toggle handler in Automation.js to update state directly
    updateAutomationInPlace: (state, action) => {
      const idx = state.automations.findIndex((a) => a._id === action.payload._id);
      if (idx !== -1) state.automations[idx] = action.payload;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAutomations.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchAutomations.fulfilled, (state, action) => { state.loading = false; state.automations = action.payload; })
      .addCase(fetchAutomations.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || 'Failed to fetch'; })
      .addCase(createAutomation.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(createAutomation.fulfilled, (state, action) => { state.loading = false; state.automations.unshift(action.payload); })
      .addCase(createAutomation.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || 'Failed to create'; })
      .addCase(updateAutomation.fulfilled, (state, action) => {
        const idx = state.automations.findIndex((a) => a._id === action.payload._id);
        if (idx !== -1) state.automations[idx] = action.payload;
      })
      .addCase(deleteAutomation.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(deleteAutomation.fulfilled, (state, action) => {
        state.loading = false;
        state.automations = state.automations.filter((a) => a._id !== action.payload);
      })
      .addCase(deleteAutomation.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || 'Failed to delete'; });
  }
});

export const { setCurrentAutomation, clearError, updateAutomationInPlace } = automationSlice.actions;
export default automationSlice.reducer;
