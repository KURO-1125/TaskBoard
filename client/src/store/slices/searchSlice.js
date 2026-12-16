import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../utils/axios';

export const performSearch = createAsyncThunk(
  'search/performSearch',
  async ({ q, limit = 20, skip = 0 }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get('/search', {
        params: { q, limit, skip }
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { message: error.message });
    }
  }
);

const initialState = {
  query: '',
  projects: [],
  tasks: [],
  totalProjects: 0,
  totalTasks: 0,
  limit: 20,
  skip: 0,
  loading: false,
  error: null
};

const searchSlice = createSlice({
  name: 'search',
  initialState,
  reducers: {
    clearSearch: (state) => {
      state.query = '';
      state.projects = [];
      state.tasks = [];
      state.error = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(performSearch.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(performSearch.fulfilled, (state, action) => {
        state.loading = false;
        state.query = action.payload.query;
        state.projects = action.payload.projects;
        state.tasks = action.payload.tasks;
        state.totalProjects = action.payload.count.projects;
        state.totalTasks = action.payload.count.tasks;
        state.limit = action.payload.limit;
        state.skip = action.payload.skip;
      })
      .addCase(performSearch.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Search failed';
      });
  }
});

export const { clearSearch } = searchSlice.actions;
export default searchSlice.reducer;
