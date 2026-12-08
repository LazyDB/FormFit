import React, { useEffect, useRef } from 'react';
import { Keyboard, ScrollView, TextInput } from 'react-native';

export function KeyboardScrollView({ animateKeyboardScroll = true, ...props }) {
  const scroll = useRef(null);
  const offset = useRef(0);

  useEffect(() => {
    let frame;
    const subscription = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const view = scroll.current;
        const input = TextInput.State.currentlyFocusedInput();
        const content = view?.getInnerViewRef();
        if (!input || !content) return;

        // Measure relative to this scroll view's content to exclude inputs in another modal.
        input.measureLayout(content, (_x, top, _width, height) => {
          view.getNativeScrollRef()?.measureInWindow((_left, viewportTop, _w, viewportHeight) => {
            if (view !== scroll.current || input !== TextInput.State.currentlyFocusedInput()) return;
            const visibleHeight = Math.min(viewportHeight, endCoordinates.screenY - viewportTop);
            const target = top + height + 16 - visibleHeight;
            if (target > offset.current && visibleHeight > 0) view.scrollTo({ y: target, animated: animateKeyboardScroll });
          });
        }, () => {});
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      subscription.remove();
    };
  }, [animateKeyboardScroll]);

  return <ScrollView
    keyboardShouldPersistTaps="handled"
    {...props}
    ref={scroll}
    scrollEventThrottle={16}
    onScroll={event => {
      offset.current = event.nativeEvent.contentOffset.y;
      props.onScroll?.(event);
    }}
  />;
}
