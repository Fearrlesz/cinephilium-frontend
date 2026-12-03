import React from 'react';
import useModal from '../../hooks/useModal';
import './NotificationModal.css';

function NotificationModal({ isOpen, onClose, title, message, type = 'success' }) {
  const modalRef = useModal(onClose, isOpen);
  if (!isOpen) return null;

  const icons = {
    success: '',
    error: '',
    info: 'ℹ',
    warning: ''
  };

  const typeLabels = {
    success: 'Успешно', 
    error: 'Ошибка',
    info: 'Информация',
    warning: 'Внимание'
  };

  const buttonLabels = {
    success: 'Отлично',
    error: 'Понятно',
    info: 'Закрыть',
    warning: 'Понял'
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-glass"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="notificationModalTitle"
        onClick={e => e.stopPropagation()}
      >
        <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть"></button>
        <div className="modal-content">
          <div className={`modal-icon ${type}`}>
            <span style={{ fontSize: '32px' }}>{icons[type] || 'ℹ'}</span>
          </div>
          <h3 className="modal-title" id="notificationModalTitle">{title || typeLabels[type] || 'Уведомление'}</h3>
          <p className="modal-message">{message}</p>
          <button className="btn-modal btn-primary" onClick={onClose}>
            {buttonLabels[type] || 'Закрыть'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default NotificationModal;
