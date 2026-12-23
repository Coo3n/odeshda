import React from 'react';

export function Wordmark({ children = 'studio.', size, as: Tag = 'span', className = '', style, ...rest }) {
  return (
    <Tag className={('sg-wordmark ' + className).trim()} style={size ? { fontSize: size, ...style } : style} {...rest}>
      {children}
    </Tag>
  );
}
