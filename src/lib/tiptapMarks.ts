import { Mark, mergeAttributes } from '@tiptap/core';

export const InsertionMark = Mark.create({
  name: 'insertion',
  inclusive: false,

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-comment-id'),
        renderHTML: (attrs) =>
          attrs.commentId ? { 'data-comment-id': attrs.commentId } : {},
      },
      suggestionId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-suggestion-id'),
        renderHTML: (attrs) =>
          attrs.suggestionId ? { 'data-suggestion-id': attrs.suggestionId } : {},
      },
      groupId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-group-id'),
        renderHTML: (attrs) =>
          attrs.groupId ? { 'data-group-id': attrs.groupId } : {},
      },
      author: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-author'),
        renderHTML: (attrs) =>
          attrs.author ? { 'data-author': attrs.author } : {},
      },
      createdAt: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-created-at'),
        renderHTML: (attrs) =>
          attrs.createdAt ? { 'data-created-at': attrs.createdAt } : {},
      },
    };
  },

  parseHTML() {
    return [
      { tag: 'ins' },
      { tag: 'span[data-mark="insertion"]' },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'ins',
      mergeAttributes(HTMLAttributes, {
        class: 'mark-insert',
        'data-mark': 'insertion',
      }),
      0,
    ];
  },
});

export const DeletionMark = Mark.create({
  name: 'deletion',
  inclusive: false,

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-comment-id'),
        renderHTML: (attrs) =>
          attrs.commentId ? { 'data-comment-id': attrs.commentId } : {},
      },
      suggestionId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-suggestion-id'),
        renderHTML: (attrs) =>
          attrs.suggestionId ? { 'data-suggestion-id': attrs.suggestionId } : {},
      },
      groupId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-group-id'),
        renderHTML: (attrs) =>
          attrs.groupId ? { 'data-group-id': attrs.groupId } : {},
      },
      author: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-author'),
        renderHTML: (attrs) =>
          attrs.author ? { 'data-author': attrs.author } : {},
      },
      createdAt: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-created-at'),
        renderHTML: (attrs) =>
          attrs.createdAt ? { 'data-created-at': attrs.createdAt } : {},
      },
    };
  },

  parseHTML() {
    return [
      { tag: 'del' },
      { tag: 's' },
      { tag: 'span[data-mark="deletion"]' },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'del',
      mergeAttributes(HTMLAttributes, {
        class: 'mark-delete',
        'data-mark': 'deletion',
      }),
      0,
    ];
  },
});

export const InlineNoteMark = Mark.create({
  name: 'inlineNote',
  inclusive: false,

  parseHTML() {
    return [{ tag: 'span[data-mark="inline-note"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        class: 'mark-inline-note',
        'data-mark': 'inline-note',
      }),
      0,
    ];
  },
});

export const CommentAnchorMark = Mark.create({
  name: 'commentAnchor',
  inclusive: false,
  excludes: '',

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-comment-id'),
        renderHTML: (attrs) =>
          attrs.commentId ? { 'data-comment-id': attrs.commentId } : {},
      },
      label: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-comment-label'),
        renderHTML: (attrs) =>
          attrs.label ? { 'data-comment-label': attrs.label } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-mark="comment-anchor"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        class: 'mark-comment-anchor',
        'data-mark': 'comment-anchor',
      }),
      0,
    ];
  },
});
