import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../utils/axios';

export const fetchProjectAnalytics = createAsyncThunk(
  'analytics/fetchProjectAnalytics',
  async (projectId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(`/projects/${projectId}/analytics`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { message: error.message });
    }
  }
);

export const fetchProjectActivity = createAsyncThunk(
  'analytics/fetchProjectActivity',
  async ({ projectId, limit = 30, skip = 0, type }, { rejectWithValue }) => {
    try {
      const params = new URLSearchParams({ limit, skip });
      if (type) params.set('type', type);
      const response = await axiosInstance.get(`/activities/project/${projectId}?${params}`);
      return { projectId, ...response.data };
    } catch (error) {
      return rejectWithValue(error.response?.data || { message: error.message });
    }
  }
);

const initialState = {
  byProject: {},
  activityByProject: {},
  loading: false,
  activityLoading: false,
  error: null
};

const analyticsSlice = createSlice({
  name: 'analytics',
  initialState,
  reducers: {
    clearAnalytics: (state, action) => {
      delete state.byProject[action.payload];
      delete state.activityByProject[action.payload];
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProjectAnalytics.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchProjectAnalytics.fulfilled, (state, action) => {
        state.loading = false;
        state.byProject[action.payload.projectId] = action.payload;
      })
      .addCase(fetchProjectAnalytics.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Failed to fetch analytics';
      })
      .addCase(fetchProjectActivity.pending, (state) => { state.activityLoading = true; })
      .addCase(fetchProjectActivity.fulfilled, (state, action) => {
        state.activityLoading = false;
        state.activityByProject[action.payload.projectId] = {
          activities: action.payload.activities,
          total: action.payload.total
        };
      })
      .addCase(fetchProjectActivity.rejected, (state) => { state.activityLoading = false; });
  }
});

export const { clearAnalytics } = analyticsSlice.actions;
export default analyticsSlice.reducer;
