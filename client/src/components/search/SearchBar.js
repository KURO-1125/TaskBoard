import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { performSearch, clearSearch } from '../../store/slices/searchSlice';
import { Search } from '@mui/icons-material';

const SearchBar = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { projects, tasks, loading } = useSelector((s) => s.search);
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Debounce search
  useEffect(() => {
    if (!query.trim() || query.length < 2) {
      dispatch(clearSearch());
      setIsOpen(false);
      return;
    }
    const id = setTimeout(() => {
      dispatch(performSearch({ q: query, limit: 6 }));
      setIsOpen(true);
    }, 300);
    return () => clearTimeout(id);
  }, [query, dispatch]);

  // Close on click outside
  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = (path) => {
    setIsOpen(false);
    setQuery('');
    dispatch(clearSearch());
    navigate(path);
  };

  const hasResults = projects.length > 0 || tasks.length > 0;

  return (
    <div ref={containerRef} className="relative w-64">
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => query.length >= 2 && setIsOpen(true)}
          placeholder="Search projects & tasks…"
          className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
        />
      </div>

      {isOpen && (
        <div className="absolute z-50 mt-1 w-full bg-white dark:bg-gray-900 rounded-lg shadow-xl border border-gray-100 dark:border-gray-700 overflow-hidden">
          {loading && (
            <p className="text-center text-sm text-gray-500 py-4">Searching…</p>
          )}
          {!loading && !hasResults && (
            <p className="text-center text-sm text-gray-500 py-4">No results</p>
          )}
          {!loading && projects.length > 0 && (
            <div>
              <p className="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wide">Projects</p>
              {projects.slice(0, 4).map((p) => (
                <button
                  key={p._id}
                  onClick={() => handleSelect(`/projects/${p._id}`)}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-2"
                >
                  🗂️ <span className="truncate">{p.title}</span>
                </button>
              ))}
            </div>
          )}
          {!loading && tasks.length > 0 && (
            <div>
              <p className="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wide border-t border-gray-100 dark:border-gray-700">Tasks</p>
              {tasks.slice(0, 4).map((t) => (
                <button
                  key={t._id}
                  onClick={() => handleSelect(`/projects/${t.project}/tasks/${t._id}`)}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-2"
                >
                  ✅ <span className="truncate">{t.title}</span>
                  {t.projectTitle && <span className="ml-auto text-xs text-gray-400 flex-shrink-0">{t.projectTitle}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchBar;
