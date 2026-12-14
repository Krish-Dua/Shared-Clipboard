import { useState, useEffect } from 'react';
import { X } from 'lucide-react';

export default function UsernameModal({ isOpen, username, onSave, onClose }) {
  const [nameInput, setNameInput] = useState(username || '');

  useEffect(() => {
    setNameInput(username || '');
  }, [username, isOpen]);

  if (!isOpen) return null;

  const handleSave = (e) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (clean.length >= 3 && clean.length <= 10) {
      onSave(clean);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-6 shadow-xl relative">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            {username ? 'Change Username' : 'Register Username'}
          </h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface p-1.5 rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block font-label text-label-md uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Username
              </label>
              <span className={`font-mono text-mono-sm tabular-nums ${nameInput.length >= 10 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>
                {nameInput.length}/10
              </span>
            </div>
            <input
              type="text"
              maxLength={10}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
              placeholder="Enter your name"
              autoFocus
              className={`w-full px-3 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border rounded-lg font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:ring-1 transition-colors ${
                nameInput.length >= 10
                  ? 'border-amber-500 focus:ring-amber-500'
                  : 'border-light-outline-variant dark:border-dark-outline-variant focus:border-light-primary dark:focus:border-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary'
              }`}
            />
            {nameInput.length >= 10 && (
              <p className="font-body text-body-sm text-amber-600 dark:text-amber-400 font-medium mt-1">
                Maximum 10 characters reached
              </p>
            )}
            {nameInput.length > 0 && nameInput.length < 3 && (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Minimum 3 characters required
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={nameInput.trim().length < 3 || nameInput.trim().length > 10}
            className="w-full py-2.5 px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed font-label text-label-lg transition-colors cursor-pointer"
          >
            Save
          </button>
        </form>
      </div>
    </div>
  );
}
