import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GroceryItem, ExpenseParticipant } from '../types';
import { sanitizeForFirestore } from '../lib/cleanData';
import { expenseService } from './expenseService';

export const groceryService = {
  subscribeGroceries(
    roomId: string,
    callback: (items: GroceryItem[]) => void,
    onError?: (err: Error) => void
  ) {
    const groceriesCol = collection(db, 'rooms', roomId, 'groceries');
    const q = query(groceriesCol, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const items: GroceryItem[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GroceryItem, 'id'>),
        }));
        callback(items);
      },
      (err) => {
        console.error('Groceries listener error:', err);
        if (onError) onError(err);
      }
    );
  },

  async addGroceryItem(
    roomId: string,
    itemData: {
      name: string;
      quantity?: string;
      category: GroceryItem['category'];
      addedByUid: string;
      addedByName: string;
    }
  ): Promise<string> {
    const groceriesCol = collection(db, 'rooms', roomId, 'groceries');
    const now = new Date().toISOString();

    const data = sanitizeForFirestore({
      name: itemData.name.trim(),
      quantity: itemData.quantity?.trim() || '',
      category: itemData.category || 'Ration',
      status: 'pending',
      addedByUid: itemData.addedByUid,
      addedByName: itemData.addedByName,
      createdAt: now,
      updatedAt: now,
    });

    const docRef = await addDoc(groceriesCol, data);
    return docRef.id;
  },

  async toggleGroceryStatus(
    roomId: string,
    itemId: string,
    newStatus: 'pending' | 'bought',
    buyerUid?: string,
    buyerName?: string,
    costPaise?: number
  ): Promise<void> {
    const itemRef = doc(db, 'rooms', roomId, 'groceries', itemId);
    const now = new Date().toISOString();

    const updates: Partial<GroceryItem> = {
      status: newStatus,
      updatedAt: now,
    };

    if (newStatus === 'bought') {
      if (buyerUid) updates.boughtByUid = buyerUid;
      if (buyerName) updates.boughtByName = buyerName;
      if (costPaise !== undefined) updates.boughtCostPaise = costPaise;
    } else {
      updates.boughtByUid = '';
      updates.boughtByName = '';
      updates.boughtCostPaise = 0;
    }

    await updateDoc(itemRef, sanitizeForFirestore(updates));
  },

  async updateGroceryItem(
    roomId: string,
    itemId: string,
    updates: {
      name?: string;
      quantity?: string;
      category?: GroceryItem['category'];
    }
  ): Promise<void> {
    const path = `rooms/${roomId}/groceries/${itemId}`;
    try {
      const itemRef = doc(db, 'rooms', roomId, 'groceries', itemId);
      const payload = sanitizeForFirestore({
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.quantity !== undefined ? { quantity: updates.quantity.trim() } : {}),
        ...(updates.category !== undefined ? { category: updates.category } : {}),
        updatedAt: new Date().toISOString(),
      });
      await updateDoc(itemRef, payload);
    } catch (error) {
      console.error('Firestore Error:', JSON.stringify({
        error: error instanceof Error ? error.message : String(error),
        operationType: 'update',
        path,
      }));
      throw error;
    }
  },

  async addMultipleGroceryItems(
    roomId: string,
    itemsData: Array<{
      name: string;
      quantity?: string;
      category: GroceryItem['category'];
      addedByUid: string;
      addedByName: string;
    }>
  ): Promise<void> {
    const groceriesCol = collection(db, 'rooms', roomId, 'groceries');
    const now = new Date().toISOString();

    const promises = itemsData.map((item) => {
      const data = sanitizeForFirestore({
        name: item.name.trim(),
        quantity: item.quantity?.trim() || '',
        category: item.category || 'Ration',
        status: 'pending',
        addedByUid: item.addedByUid,
        addedByName: item.addedByName,
        createdAt: now,
        updatedAt: now,
      });
      return addDoc(groceriesCol, data);
    });

    await Promise.all(promises);
  },

  async deleteGroceryItem(roomId: string, itemId: string): Promise<void> {
    const itemRef = doc(db, 'rooms', roomId, 'groceries', itemId);
    await deleteDoc(itemRef);
  },

  async convertGroceryToExpense(
    roomId: string,
    groceryItem: GroceryItem,
    amountPaise: number,
    paidByUid: string,
    paidByName: string,
    splitBetween: string[],
    splitDetails: ExpenseParticipant[]
  ): Promise<string> {
    // 1. Add as an expense in room khata
    const todayStr = new Date().toISOString().split('T')[0];
    const expenseId = await expenseService.addExpense(
      roomId,
      {
        title: groceryItem.name + (groceryItem.quantity ? ` (${groceryItem.quantity})` : ''),
        amountPaise,
        category: 'Groceries',
        paidByUid,
        paidByName,
        date: todayStr,
        splitBetween,
        splitDetails,
        notes: `Bought from Room Ration Checklist`,
      },
      paidByUid
    );

    // 2. Mark grocery as bought and linked to expense
    const itemRef = doc(db, 'rooms', roomId, 'groceries', groceryItem.id);
    const now = new Date().toISOString();
    await updateDoc(
      itemRef,
      sanitizeForFirestore({
        status: 'bought',
        boughtByUid: paidByUid,
        boughtByName: paidByName,
        boughtCostPaise: amountPaise,
        convertedToExpenseId: expenseId,
        updatedAt: now,
      })
    );

    return expenseId;
  },
};
